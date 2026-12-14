"""Pure decisions: which preset a zone wants and what to do with a thermostat.

Nothing here talks to Home Assistant, so it is easy to test.
"""

from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime, timedelta

from .const import (
    FOLLOWING_PRESETS,
    PLAN_PRESETS,
    PRESET_BOOST,
    PRESET_COMFORT,
    PRESET_ECO,
    PRESET_NONE,
)
from .models import Boost, Zone, in_intervals, preset_at


def lower(first: str, second: str) -> str:
    """The lower of two plan presets (frost < eco < comfort < boost)."""
    return min(first, second, key=PLAN_PRESETS.index)


def desired_preset(
    zone: Zone, boost: Boost, now: datetime, away: bool, away_preset: str
) -> str:
    """The preset the zone should run on now.

    Away caps the plan at the away preset (a frost block stays frost) and
    skips boost. The boost window lifts eco and comfort blocks of zones that
    take part; frost blocks stay frost.
    """
    plan = preset_at(zone.week, now)
    if away:
        return lower(plan, away_preset)
    if (
        zone.boost
        and boost.enabled
        and plan in (PRESET_ECO, PRESET_COMFORT)
        and in_intervals(boost.week, now)
    ):
        return PRESET_BOOST
    return plan


@dataclass(slots=True)
class ThermostatRecord:
    """What the scheduler remembers about one thermostat."""

    last_applied: str | None = None
    manual_since: datetime | None = None

    def as_dict(self) -> dict[str, str | None]:
        return {
            "last_applied": self.last_applied,
            "manual_since": self.manual_since.isoformat() if self.manual_since else None,
        }


# Why a thermostat is left alone.
HOLD_MANUAL = "manual"  # preset none, within the manual time
HOLD_KEPT = "kept"  # frost or boost that someone else chose
HOLD_UNAVAILABLE = "unavailable"


@dataclass(slots=True, frozen=True)
class Decision:
    """``preset`` to set, or ``hold`` with the reason it is left alone."""

    preset: str | None = None
    hold: str | None = None
    until: datetime | None = None


def manual_until(record: ThermostatRecord, manual_minutes: int) -> datetime | None:
    if record.manual_since is None:
        return None
    return record.manual_since + timedelta(minutes=manual_minutes)


def decide(
    current: str | None,
    desired: str,
    record: ThermostatRecord,
    now: datetime,
    manual_minutes: int,
    *,
    force: bool = False,
) -> Decision:
    """What to do with one thermostat.

    - Unavailable thermostats are skipped.
    - ``force`` (back to schedule) always sets the plan.
    - Preset none is a manual change: it holds for ``manual_minutes``.
    - Frost or boost that the scheduler did not set was chosen on purpose and
      holds until someone goes back to the schedule.
    - Eco, comfort and whatever the scheduler set itself follow the plan.
    """
    if current is None:
        return Decision(hold=HOLD_UNAVAILABLE)
    if force:
        return Decision(preset=None if current == desired else desired)
    if current == PRESET_NONE:
        until = manual_until(record, manual_minutes)
        if until is None or now < until:
            return Decision(hold=HOLD_MANUAL, until=until)
        return Decision(preset=desired)
    if current not in FOLLOWING_PRESETS and current != record.last_applied:
        return Decision(hold=HOLD_KEPT)
    if current == desired:
        return Decision()
    return Decision(preset=desired)
