"""Buttons: back to the schedule, per zone."""

from __future__ import annotations

from homeassistant.components.button import ButtonEntity
from homeassistant.core import HomeAssistant, callback
from homeassistant.helpers.entity_platform import AddConfigEntryEntitiesCallback

from . import PresetScheduleConfigEntry
from .entity import ZoneEntity
from .models import Zone


async def async_setup_entry(
    hass: HomeAssistant,
    entry: PresetScheduleConfigEntry,
    async_add_entities: AddConfigEntryEntitiesCallback,
) -> None:
    engine = entry.runtime_data

    @callback
    def add_zones(zones: list[Zone]) -> None:
        async_add_entities(ResumeButton(engine, zone, "resume") for zone in zones)

    add_zones(list(engine.zones.values()))
    entry.async_on_unload(engine.register_zone_adder(add_zones))


class ResumeButton(ZoneEntity, ButtonEntity):
    _attr_translation_key = "resume"

    async def async_press(self) -> None:
        await self.engine.async_resume(zone_id=self.zone_id)
