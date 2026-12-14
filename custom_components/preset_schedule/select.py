"""Select: presence mode (auto / home / away)."""

from __future__ import annotations

from homeassistant.components.select import SelectEntity
from homeassistant.core import HomeAssistant
from homeassistant.helpers.entity_platform import AddConfigEntryEntitiesCallback

from . import PresetScheduleConfigEntry
from .const import PRESENCE_MODES
from .entity import ScheduleEntity


async def async_setup_entry(
    hass: HomeAssistant,
    entry: PresetScheduleConfigEntry,
    async_add_entities: AddConfigEntryEntitiesCallback,
) -> None:
    async_add_entities([PresenceModeSelect(entry.runtime_data, "presence_mode")])


class PresenceModeSelect(ScheduleEntity, SelectEntity):
    _attr_translation_key = "presence_mode"
    _attr_options = list(PRESENCE_MODES)

    @property
    def current_option(self) -> str:
        return self.engine.store.presence_mode

    async def async_select_option(self, option: str) -> None:
        await self.engine.async_set_presence_mode(option)
