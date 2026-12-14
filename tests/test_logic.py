"""Model and decision rules, without Home Assistant running."""

from __future__ import annotations

from datetime import UTC, datetime, time, timedelta
from zoneinfo import ZoneInfo

import pytest
import voluptuous as vol

from custom_components.preset_schedule.logic import (
    HOLD_KEPT,
    HOLD_MANUAL,
    HOLD_UNAVAILABLE,
    ThermostatRecord,
    decide,
    desired_preset,
)
from custom_components.preset_schedule.models import (
    Boost,
    Interval,
    Zone,
    day_from_list,
    interval_week_from_dict,
    next_boundary,
    preset_at,
    schedule_helper_to_intervals,
    settings_from_dict,
    week_from_dict,
    week_from_intervals,
    zone_from_dict,
)

TZ = ZoneInfo("Europe/Berlin")
DAYS = ("mon", "tue", "wed", "thu", "fri", "sat", "sun")
# Monday
MON = datetime(2026, 12, 14, tzinfo=TZ)


def at(day_offset: int, hh: int, mm: int = 0) -> datetime:
    return MON + timedelta(days=day_offset, hours=hh, minutes=mm)


def day(*blocks: tuple[str, str]) -> list[dict]:
    return [{"start": start, "preset": preset} for start, preset in blocks]


WEEK = week_from_dict(
    {d: day(("00:00", "eco"), ("07:30", "comfort"), ("22:30", "eco")) for d in DAYS}
)
BOOST = Boost(
    enabled=True,
    week=interval_week_from_dict(
        {d: [{"start": "05:30", "end": "08:00"}] for d in DAYS[:5]}
    ),
)


def zone(boost: bool = True, week=WEEK) -> Zone:
    return Zone(id="z", name="Zone", thermostats=["climate.a"], week=week, boost=boost)


def test_day_validation_and_merge() -> None:
    blocks = day_from_list(day(("00:00", "eco"), ("06:00", "eco"), ("08:15", "comfort")))
    assert [(b.start, b.preset) for b in blocks] == [(0, "eco"), (8 * 60 + 15, "comfort")]
    with pytest.raises(vol.Invalid):
        day_from_list(day(("01:00", "eco")))
    with pytest.raises(vol.Invalid):
        day_from_list(day(("00:00", "eco"), ("06:10", "comfort")))
    with pytest.raises(vol.Invalid):
        day_from_list(day(("00:00", "warm")))
    with pytest.raises(vol.Invalid):
        day_from_list(day(("00:00", "eco"), ("24:00", "comfort")))
    with pytest.raises(vol.Invalid):
        day_from_list([])


def test_zone_and_settings_validation() -> None:
    with pytest.raises(vol.Invalid):
        zone_from_dict({"name": "x", "thermostats": ["light.a"]})
    with pytest.raises(vol.Invalid):
        zone_from_dict({"name": " "})
    z = zone_from_dict({"name": "A", "thermostats": ["climate.a", "climate.a"]})
    assert z.thermostats == ["climate.a"]
    assert preset_at(z.week, at(0, 12)) == "comfort"
    settings = settings_from_dict({"manual_minutes": "90", "persons": ["person.a"]})
    assert settings.manual_minutes == 90
    assert settings_from_dict({"away_preset": "frost"}, settings).persons == ["person.a"]
    with pytest.raises(vol.Invalid):
        settings_from_dict({"away_preset": "comfort"})


def test_intervals_join() -> None:
    week = interval_week_from_dict(
        {"mon": [{"start": "06:00", "end": "08:00"}, {"start": "07:00", "end": "09:00"}]}
    )
    assert week["mon"] == (Interval(360, 540),)
    assert week["tue"] == ()


def test_desired_follows_plan_boost_and_away() -> None:
    z = zone()
    assert desired_preset(z, BOOST, at(0, 3), False, "eco") == "eco"
    # Boost window lifts eco and comfort on weekdays.
    assert desired_preset(z, BOOST, at(0, 6), False, "eco") == "boost"
    assert desired_preset(z, BOOST, at(0, 7, 45), False, "eco") == "boost"
    assert desired_preset(z, BOOST, at(0, 8), False, "eco") == "comfort"
    # Not on weekends, not for zones that do not take part, not when switched off.
    assert desired_preset(z, BOOST, at(5, 6), False, "eco") == "eco"
    assert desired_preset(zone(boost=False), BOOST, at(0, 6), False, "eco") == "eco"
    off = Boost(enabled=False, week=BOOST.week)
    assert desired_preset(z, off, at(0, 6), False, "eco") == "eco"
    # Away caps at the away preset and skips boost.
    assert desired_preset(z, BOOST, at(0, 6), True, "eco") == "eco"
    assert desired_preset(z, BOOST, at(0, 12), True, "eco") == "eco"
    assert desired_preset(z, BOOST, at(0, 12), True, "frost") == "frost"
    frost_week = week_from_dict({d: day(("00:00", "frost")) for d in DAYS})
    assert desired_preset(zone(week=frost_week), BOOST, at(0, 6), False, "eco") == "frost"
    assert desired_preset(zone(week=frost_week), BOOST, at(0, 12), True, "eco") == "frost"


NOW = at(0, 12)


def test_decide_follows_and_holds() -> None:
    record = ThermostatRecord()
    assert decide("eco", "comfort", record, NOW, 120).preset == "comfort"
    assert decide("comfort", "comfort", record, NOW, 120).preset is None
    assert decide(None, "comfort", record, NOW, 120).hold == HOLD_UNAVAILABLE
    # Frost or boost someone else chose is kept.
    kept = decide("frost", "comfort", record, NOW, 120)
    assert (kept.preset, kept.hold) == (None, HOLD_KEPT)
    assert decide("boost", "eco", record, NOW, 120).hold == HOLD_KEPT
    # ...but boost the schedule set itself follows the plan.
    assert decide("boost", "comfort", ThermostatRecord("boost"), NOW, 120).preset == "comfort"
    # Back to schedule overrides everything.
    assert decide("frost", "comfort", record, NOW, 120, force=True).preset == "comfort"


def test_decide_manual_time() -> None:
    record = ThermostatRecord(manual_since=NOW - timedelta(minutes=119))
    held = decide("none", "eco", record, NOW, 120)
    assert held.hold == HOLD_MANUAL
    assert held.until == NOW + timedelta(minutes=1)
    record.manual_since = NOW - timedelta(minutes=120)
    assert decide("none", "eco", record, NOW, 120).preset == "eco"
    # Unknown start: hold, the engine starts counting.
    assert decide("none", "eco", ThermostatRecord(), NOW, 120).hold == HOLD_MANUAL


def test_next_boundary() -> None:
    z = zone()
    assert next_boundary(z, BOOST, at(0, 6)) == at(0, 7, 30)
    assert next_boundary(z, BOOST, at(0, 7, 30)) == at(0, 8)
    assert next_boundary(z, BOOST, at(4, 23)) == at(5, 0)
    assert next_boundary(zone(boost=False), BOOST, at(0, 1)) == at(0, 7, 30)


def test_next_boundary_across_dst() -> None:
    # 2026-03-29 is the spring change in Berlin: 02:00 jumps to 03:00.
    z = zone(week=week_from_dict({d: day(("00:00", "eco"), ("07:30", "comfort")) for d in DAYS}))
    before = datetime(2026, 3, 29, 1, 0, tzinfo=TZ)
    moment = next_boundary(z, Boost(enabled=False), before)
    assert moment == datetime(2026, 3, 29, 7, 30, tzinfo=TZ)
    # Real time between them is one hour shorter than the wall clock suggests.
    assert moment.astimezone(UTC) - before.astimezone(UTC) == timedelta(hours=5, minutes=30)


def test_schedule_helper_import() -> None:
    raw = {
        "monday": [{"from": "05:30:00", "to": "08:00:00"}, {"from": "19:00:00", "to": "21:30:00"}],
        "saturday": [{"from": time(0, 0), "to": time(23, 59, 59)}],
        "sunday": [{"from": "00:00:00", "to": "24:00:00"}],
        "tuesday": [{"from": "07:05:00", "to": "22:23:00"}],
    }
    intervals = schedule_helper_to_intervals(raw)
    assert intervals["mon"] == (Interval(330, 480), Interval(1140, 1290))
    assert intervals["sat"] == (Interval(0, 1440),)
    assert intervals["sun"] == (Interval(0, 1440),)
    assert intervals["tue"] == (Interval(420, 1350),)
    assert intervals["wed"] == ()
    week = week_from_intervals(intervals)
    assert [(b.start, b.preset) for b in week["mon"]] == [
        (0, "eco"),
        (330, "comfort"),
        (480, "eco"),
        (1140, "comfort"),
        (1290, "eco"),
    ]
    assert [(b.start, b.preset) for b in week["sat"]] == [(0, "comfort")]
    assert [(b.start, b.preset) for b in week["wed"]] == [(0, "eco")]
