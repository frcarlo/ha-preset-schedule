"""Preset Heating Schedule: weekly plans that switch thermostat presets per zone."""

from __future__ import annotations

from homeassistant.config_entries import ConfigEntry
from homeassistant.const import Platform
from homeassistant.core import HomeAssistant
from homeassistant.helpers import config_validation as cv, device_registry as dr
from homeassistant.helpers.typing import ConfigType

from .const import DOMAIN, TITLE
from .engine import ScheduleEngine
from .panel import async_register_panel, async_unregister_panel
from .services import async_setup_services
from .store import ScheduleStore
from .websocket import async_setup_websocket

PLATFORMS = [Platform.BUTTON, Platform.SELECT, Platform.SENSOR, Platform.SWITCH]

CONFIG_SCHEMA = cv.config_entry_only_config_schema(DOMAIN)

type PresetScheduleConfigEntry = ConfigEntry[ScheduleEngine]


async def async_setup(hass: HomeAssistant, config: ConfigType) -> bool:
    async_setup_websocket(hass)
    async_setup_services(hass)
    return True


async def async_setup_entry(hass: HomeAssistant, entry: PresetScheduleConfigEntry) -> bool:
    store = ScheduleStore(hass)
    await store.async_load()
    engine = ScheduleEngine(hass, entry, store)
    entry.runtime_data = engine
    hub = dr.async_get(hass).async_get_or_create(
        config_entry_id=entry.entry_id,
        identifiers={(DOMAIN, entry.entry_id)},
        name=TITLE,
        entry_type=dr.DeviceEntryType.SERVICE,
    )
    engine.hub_device_id = hub.id
    await hass.config_entries.async_forward_entry_setups(entry, PLATFORMS)
    await engine.async_start()
    await async_register_panel(hass)
    return True


async def async_unload_entry(hass: HomeAssistant, entry: PresetScheduleConfigEntry) -> bool:
    engine = entry.runtime_data
    engine.async_stop()
    await engine.store.async_flush()
    async_unregister_panel(hass)
    return await hass.config_entries.async_unload_platforms(entry, PLATFORMS)


async def async_remove_entry(hass: HomeAssistant, entry: ConfigEntry) -> None:
    await ScheduleStore(hass).async_remove()
