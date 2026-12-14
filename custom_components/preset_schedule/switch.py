"""Switches: control on/off, boost window, and one per zone."""

from __future__ import annotations

from typing import Any

from homeassistant.components.switch import SwitchEntity
from homeassistant.const import EntityCategory
from homeassistant.core import HomeAssistant, callback
from homeassistant.helpers.entity_platform import AddConfigEntryEntitiesCallback

from . import PresetScheduleConfigEntry
from .entity import ScheduleEntity, ZoneEntity
from .models import Zone


async def async_setup_entry(
    hass: HomeAssistant,
    entry: PresetScheduleConfigEntry,
    async_add_entities: AddConfigEntryEntitiesCallback,
) -> None:
    engine = entry.runtime_data
    async_add_entities([ControlSwitch(engine, "control"), BoostSwitch(engine, "boost")])

    @callback
    def add_zones(zones: list[Zone]) -> None:
        async_add_entities(ZoneSwitch(engine, zone, "schedule") for zone in zones)

    add_zones(list(engine.zones.values()))
    entry.async_on_unload(engine.register_zone_adder(add_zones))


class ControlSwitch(ScheduleEntity, SwitchEntity):
    """Off: dry run, nothing is set, the panel shows what would be set."""

    _attr_translation_key = "control"
    _attr_entity_category = EntityCategory.CONFIG

    @property
    def is_on(self) -> bool:
        return self.engine.active

    async def async_turn_on(self, **kwargs: Any) -> None:
        await self.engine.async_set_active(True)

    async def async_turn_off(self, **kwargs: Any) -> None:
        await self.engine.async_set_active(False)


class BoostSwitch(ScheduleEntity, SwitchEntity):
    _attr_translation_key = "boost"

    @property
    def is_on(self) -> bool:
        return self.engine.boost.enabled

    async def async_turn_on(self, **kwargs: Any) -> None:
        await self.engine.async_set_boost_enabled(True)

    async def async_turn_off(self, **kwargs: Any) -> None:
        await self.engine.async_set_boost_enabled(False)


class ZoneSwitch(ZoneEntity, SwitchEntity):
    _attr_translation_key = "schedule"

    @property
    def is_on(self) -> bool | None:
        zone = self.zone
        return zone.enabled if zone else None

    async def async_turn_on(self, **kwargs: Any) -> None:
        await self.engine.async_set_zone_enabled(self.zone_id, True)

    async def async_turn_off(self, **kwargs: Any) -> None:
        await self.engine.async_set_zone_enabled(self.zone_id, False)
