"""Base entities."""

from __future__ import annotations

from homeassistant.helpers.device_registry import DeviceEntryType, DeviceInfo
from homeassistant.helpers.dispatcher import async_dispatcher_connect
from homeassistant.helpers.entity import Entity

from .const import DOMAIN, SIGNAL_UPDATED, TITLE
from .engine import ScheduleEngine
from .models import Zone


class ScheduleEntity(Entity):
    """Updates whenever the scheduler changes."""

    _attr_has_entity_name = True
    _attr_should_poll = False

    def __init__(self, engine: ScheduleEngine, key: str) -> None:
        self.engine = engine
        entry_id = engine.entry.entry_id
        self._attr_unique_id = f"{entry_id}_{key}"
        self._attr_device_info = DeviceInfo(
            identifiers={(DOMAIN, entry_id)},
            name=TITLE,
            entry_type=DeviceEntryType.SERVICE,
        )

    async def async_added_to_hass(self) -> None:
        self.async_on_remove(
            async_dispatcher_connect(self.hass, SIGNAL_UPDATED, self.async_write_ha_state)
        )


class ZoneEntity(ScheduleEntity):
    """An entity of one zone, on the zone's own device."""

    def __init__(self, engine: ScheduleEngine, zone: Zone, key: str) -> None:
        super().__init__(engine, f"{zone.id}_{key}")
        self.zone_id = zone.id
        entry_id = engine.entry.entry_id
        self._attr_device_info = DeviceInfo(
            identifiers={(DOMAIN, f"{entry_id}_{zone.id}")},
            name=zone.name,
            entry_type=DeviceEntryType.SERVICE,
        )
        if engine.hub_device_id:
            self._attr_device_info["via_device_id"] = engine.hub_device_id

    @property
    def zone(self) -> Zone | None:
        return self.engine.zones.get(self.zone_id)

    @property
    def available(self) -> bool:
        return self.zone is not None
