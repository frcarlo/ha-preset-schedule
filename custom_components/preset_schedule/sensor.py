"""Sensors: the preset each zone wants, and home/away."""

from __future__ import annotations

from typing import Any

from homeassistant.components.sensor import SensorDeviceClass, SensorEntity
from homeassistant.core import HomeAssistant, callback
from homeassistant.helpers.entity_platform import AddConfigEntryEntitiesCallback

from . import PresetScheduleConfigEntry
from .const import PLAN_PRESETS
from .entity import ScheduleEntity, ZoneEntity
from .logic import HOLD_KEPT, HOLD_MANUAL
from .models import Zone


async def async_setup_entry(
    hass: HomeAssistant,
    entry: PresetScheduleConfigEntry,
    async_add_entities: AddConfigEntryEntitiesCallback,
) -> None:
    engine = entry.runtime_data
    async_add_entities([PresenceSensor(engine, "presence")])

    @callback
    def add_zones(zones: list[Zone]) -> None:
        async_add_entities(ZonePresetSensor(engine, zone, "preset") for zone in zones)

    add_zones(list(engine.zones.values()))
    entry.async_on_unload(engine.register_zone_adder(add_zones))


class PresenceSensor(ScheduleEntity, SensorEntity):
    _attr_translation_key = "presence"
    _attr_device_class = SensorDeviceClass.ENUM
    _attr_options = ["home", "away"]

    @property
    def native_value(self) -> str:
        return "away" if self.engine.away else "home"


class ZonePresetSensor(ZoneEntity, SensorEntity):
    _attr_translation_key = "preset"
    _attr_device_class = SensorDeviceClass.ENUM
    _attr_options = list(PLAN_PRESETS)

    @property
    def native_value(self) -> str | None:
        zone = self.zone
        return self.engine.desired(zone) if zone else None

    @property
    def extra_state_attributes(self) -> dict[str, Any] | None:
        zone = self.zone
        if zone is None:
            return None
        status = self.engine.zone_status(zone)
        thermostats = [self.engine.thermostat_status(t, zone) for t in zone.thermostats]
        return {
            "next_change": status["next_change"],
            "next_preset": status["next_preset"],
            "thermostats": list(zone.thermostats),
            "manual": [t["entity_id"] for t in thermostats if t["hold"] == HOLD_MANUAL],
            "kept": [t["entity_id"] for t in thermostats if t["hold"] == HOLD_KEPT],
            "boost": zone.boost,
        }
