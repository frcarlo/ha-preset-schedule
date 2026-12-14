"""Schedule data model, validation and time arithmetic.

A zone's day is a list of back-to-back blocks covering 00:00-24:00: the first
block starts at 00:00 and each block lasts until the next one starts. Each
block names a preset, never a temperature.

The boost window is a separate week of intervals; zones that take part run on
boost inside it.
"""

from __future__ import annotations

from dataclasses import dataclass, field, replace
from datetime import date, datetime, time, timedelta
from typing import Any

import voluptuous as vol

from .const import (
    DEFAULT_AWAY_DELAY_MINUTES,
    DEFAULT_AWAY_PRESET,
    DEFAULT_MANUAL_MINUTES,
    DEFAULT_START_DELAY_SECONDS,
    MINUTES_PER_DAY,
    PLAN_PRESETS,
    PRESET_COMFORT,
    PRESET_ECO,
    PRESET_FROST,
    SLOT_MINUTES,
    WEEKDAYS,
)


@dataclass(slots=True, frozen=True)
class Block:
    """A block of a zone's day. ``start`` is in minutes since midnight."""

    start: int
    preset: str


@dataclass(slots=True, frozen=True)
class Interval:
    """A stretch of a day, ``start`` <= minute < ``end``."""

    start: int
    end: int


Week = dict[str, tuple[Block, ...]]
IntervalWeek = dict[str, tuple[Interval, ...]]


@dataclass(slots=True)
class Zone:
    """Thermostats that share one plan."""

    id: str
    name: str
    thermostats: list[str]
    week: Week
    icon: str = "mdi:home-thermometer"
    boost: bool = False
    enabled: bool = True

    def as_dict(self) -> dict[str, Any]:
        return {
            "id": self.id,
            "name": self.name,
            "icon": self.icon,
            "thermostats": list(self.thermostats),
            "boost": self.boost,
            "enabled": self.enabled,
            "week": week_as_dict(self.week),
        }


@dataclass(slots=True)
class Boost:
    """The shared boost window."""

    enabled: bool = True
    week: IntervalWeek = field(default_factory=lambda: {day: () for day in WEEKDAYS})

    def as_dict(self) -> dict[str, Any]:
        return {"enabled": self.enabled, "week": interval_week_as_dict(self.week)}


@dataclass(slots=True)
class Settings:
    """Behaviour shared by all zones."""

    manual_minutes: int = DEFAULT_MANUAL_MINUTES
    away_preset: str = DEFAULT_AWAY_PRESET
    away_delay_minutes: int = DEFAULT_AWAY_DELAY_MINUTES
    start_delay_seconds: int = DEFAULT_START_DELAY_SECONDS
    persons: list[str] = field(default_factory=list)

    def as_dict(self) -> dict[str, Any]:
        return {
            "manual_minutes": self.manual_minutes,
            "away_preset": self.away_preset,
            "away_delay_minutes": self.away_delay_minutes,
            "start_delay_seconds": self.start_delay_seconds,
            "persons": list(self.persons),
        }


# ---------------------------------------------------------------- validation


def _minute(value: Any) -> int:
    """A minute of the day on the 15 minute grid, as int or "HH:MM"."""
    if isinstance(value, str):
        try:
            hours, minutes = value.split(":")[:2]
            value = int(hours) * 60 + int(minutes)
        except ValueError as err:
            raise vol.Invalid(f"invalid time {value!r}") from err
    if isinstance(value, bool) or not isinstance(value, int):
        raise vol.Invalid(f"invalid time {value!r}")
    if not 0 <= value <= MINUTES_PER_DAY:
        raise vol.Invalid(f"time out of range: {value}")
    if value % SLOT_MINUTES:
        raise vol.Invalid(f"time must be on the {SLOT_MINUTES} minute grid: {value}")
    return value


def day_from_list(raw: Any) -> tuple[Block, ...]:
    """Validate one day of blocks and merge neighbours with the same preset."""
    if not isinstance(raw, list) or not raw:
        raise vol.Invalid("a day needs at least one block")
    blocks: list[Block] = []
    for item in raw:
        if not isinstance(item, dict):
            raise vol.Invalid("a block must be an object")
        start = _minute(item.get("start"))
        preset = item.get("preset")
        if preset not in PLAN_PRESETS:
            raise vol.Invalid(f"unknown preset {preset!r}")
        if start >= MINUTES_PER_DAY:
            raise vol.Invalid("a block cannot start at 24:00")
        blocks.append(Block(start, preset))
    blocks.sort(key=lambda b: b.start)
    if blocks[0].start != 0:
        raise vol.Invalid("the first block must start at 00:00")
    merged: list[Block] = []
    for block in blocks:
        if merged and block.start == merged[-1].start:
            raise vol.Invalid("two blocks start at the same time")
        if merged and block.preset == merged[-1].preset:
            continue
        merged.append(block)
    return tuple(merged)


def week_from_dict(raw: Any) -> Week:
    if not isinstance(raw, dict):
        raise vol.Invalid("a week must be an object")
    return {day: day_from_list(raw.get(day)) for day in WEEKDAYS}


def intervals_from_list(raw: Any) -> tuple[Interval, ...]:
    """Validate a day of intervals; overlapping or touching ones are joined."""
    if raw is None:
        return ()
    if not isinstance(raw, list):
        raise vol.Invalid("a day of intervals must be a list")
    items: list[Interval] = []
    for item in raw:
        if not isinstance(item, dict):
            raise vol.Invalid("an interval must be an object")
        start, end = _minute(item.get("start")), _minute(item.get("end"))
        if end <= start:
            raise vol.Invalid("an interval must end after it starts")
        items.append(Interval(start, end))
    items.sort(key=lambda i: i.start)
    joined: list[Interval] = []
    for item in items:
        if joined and item.start <= joined[-1].end:
            last = joined[-1]
            joined[-1] = Interval(last.start, max(last.end, item.end))
        else:
            joined.append(item)
    return tuple(joined)


def interval_week_from_dict(raw: Any) -> IntervalWeek:
    if not isinstance(raw, dict):
        raise vol.Invalid("a week must be an object")
    return {day: intervals_from_list(raw.get(day)) for day in WEEKDAYS}


def zone_from_dict(raw: Any) -> Zone:
    if not isinstance(raw, dict):
        raise vol.Invalid("a zone must be an object")
    name = str(raw.get("name") or "").strip()
    if not name:
        raise vol.Invalid("a zone needs a name")
    thermostats = raw.get("thermostats") or []
    if not isinstance(thermostats, list) or not all(
        isinstance(t, str) and t.startswith("climate.") for t in thermostats
    ):
        raise vol.Invalid("thermostats must be climate entities")
    return Zone(
        id=str(raw.get("id") or ""),
        name=name,
        icon=str(raw.get("icon") or "mdi:home-thermometer"),
        thermostats=list(dict.fromkeys(thermostats)),
        boost=bool(raw.get("boost", False)),
        enabled=bool(raw.get("enabled", True)),
        week=week_from_dict(raw["week"]) if "week" in raw else default_week(),
    )


def boost_from_dict(raw: Any) -> Boost:
    if not isinstance(raw, dict):
        raise vol.Invalid("boost must be an object")
    return Boost(
        enabled=bool(raw.get("enabled", True)),
        week=interval_week_from_dict(raw.get("week") or {}),
    )


def settings_from_dict(raw: Any, base: Settings | None = None) -> Settings:
    """Validate settings; keys that are left out keep their value from ``base``."""
    if not isinstance(raw, dict):
        raise vol.Invalid("settings must be an object")
    settings = replace(base) if base else Settings()
    if "manual_minutes" in raw:
        settings.manual_minutes = vol.All(vol.Coerce(int), vol.Range(5, 24 * 60))(
            raw["manual_minutes"]
        )
    if "away_preset" in raw:
        settings.away_preset = vol.In((PRESET_FROST, PRESET_ECO))(raw["away_preset"])
    if "away_delay_minutes" in raw:
        settings.away_delay_minutes = vol.All(vol.Coerce(int), vol.Range(0, 24 * 60))(
            raw["away_delay_minutes"]
        )
    if "start_delay_seconds" in raw:
        settings.start_delay_seconds = vol.All(vol.Coerce(int), vol.Range(0, 3600))(
            raw["start_delay_seconds"]
        )
    if "persons" in raw:
        persons = raw["persons"]
        if not isinstance(persons, list) or not all(
            isinstance(p, str) and p.startswith("person.") for p in persons
        ):
            raise vol.Invalid("persons must be person entities")
        settings.persons = list(dict.fromkeys(persons))
    return settings


# ----------------------------------------------------------------- export


def week_as_dict(week: Week) -> dict[str, list[dict[str, Any]]]:
    return {
        day: [{"start": b.start, "preset": b.preset} for b in week[day]] for day in WEEKDAYS
    }


def interval_week_as_dict(week: IntervalWeek) -> dict[str, list[dict[str, int]]]:
    return {day: [{"start": i.start, "end": i.end} for i in week[day]] for day in WEEKDAYS}


def default_week() -> Week:
    """Comfort 06:00-22:00, eco otherwise."""
    day = (Block(0, PRESET_ECO), Block(6 * 60, PRESET_COMFORT), Block(22 * 60, PRESET_ECO))
    return {d: day for d in WEEKDAYS}


def week_from_intervals(
    intervals: IntervalWeek, inside: str = PRESET_COMFORT, outside: str = PRESET_ECO
) -> Week:
    """Turn on/off intervals (like a schedule helper) into a block week."""
    week: Week = {}
    for day in WEEKDAYS:
        raw = [{"start": 0, "preset": outside}]
        for interval in intervals[day]:
            raw.append({"start": interval.start, "preset": inside})
            if interval.end < MINUTES_PER_DAY:
                raw.append({"start": interval.end, "preset": outside})
        # A block at 00:00 replaces the default one.
        by_start = {item["start"]: item for item in raw}
        week[day] = day_from_list(sorted(by_start.values(), key=lambda i: i["start"]))
    return week


def schedule_helper_to_intervals(raw: dict[str, Any]) -> IntervalWeek:
    """Read the answer of ``schedule.get_schedule`` for one entity.

    Times arrive as "HH:MM:SS" strings or ``time`` objects; ends of 23:59 and
    24:00 both mean midnight. Times off the 15 minute grid are rounded to it.
    """
    long_names = {
        "monday": "mon",
        "tuesday": "tue",
        "wednesday": "wed",
        "thursday": "thu",
        "friday": "fri",
        "saturday": "sat",
        "sunday": "sun",
    }

    def to_minute(value: Any, is_end: bool) -> int:
        if isinstance(value, time):
            minute = value.hour * 60 + value.minute
            if is_end and value == time.max.replace(microsecond=0):
                minute = MINUTES_PER_DAY
        else:
            hours, minutes = str(value).split(":")[:2]
            minute = int(hours) * 60 + int(minutes)
        if is_end and minute >= MINUTES_PER_DAY - 1:
            return MINUTES_PER_DAY
        return min(MINUTES_PER_DAY, round(minute / SLOT_MINUTES) * SLOT_MINUTES)

    week: IntervalWeek = {}
    for long_name, day in long_names.items():
        items = []
        for item in raw.get(long_name) or []:
            start, end = to_minute(item["from"], False), to_minute(item["to"], True)
            if end > start:
                items.append({"start": start, "end": end})
        week[day] = intervals_from_list(items)
    return week


# ------------------------------------------------------------ time arithmetic


def weekday_key(moment: datetime) -> str:
    return WEEKDAYS[moment.weekday()]


def minute_of_day(moment: datetime) -> int:
    return moment.hour * 60 + moment.minute


def preset_at(week: Week, moment: datetime) -> str:
    """The plan's preset at a local moment."""
    minute = minute_of_day(moment)
    current = week[weekday_key(moment)][0].preset
    for block in week[weekday_key(moment)]:
        if block.start > minute:
            break
        current = block.preset
    return current


def in_intervals(week: IntervalWeek, moment: datetime) -> bool:
    minute = minute_of_day(moment)
    return any(i.start <= minute < i.end for i in week[weekday_key(moment)])


def at_minute(day: date, minute: int, tz: Any) -> datetime:
    """Local datetime of a minute of a day; 24:00 is the next day's 00:00."""
    if minute >= MINUTES_PER_DAY:
        return datetime.combine(day + timedelta(days=1), time(0, 0), tzinfo=tz)
    return datetime.combine(day, time(minute // 60, minute % 60), tzinfo=tz)


def next_boundary(zone: Zone, boost: Boost, now: datetime) -> datetime | None:
    """The next moment after ``now`` at which the zone's plan or boost changes."""
    tz = now.tzinfo
    for offset in range(8):
        day = now.date() + timedelta(days=offset)
        key = WEEKDAYS[day.weekday()]
        minutes = {b.start for b in zone.week[key]}
        if zone.boost and boost.enabled:
            for interval in boost.week[key]:
                minutes.update((interval.start, interval.end))
        moments = sorted(at_minute(day, m, tz) for m in minutes)
        for moment in moments:
            if moment > now:
                return moment
    return None
