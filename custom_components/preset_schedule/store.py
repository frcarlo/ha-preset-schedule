"""Persistent storage.

The plans the user edits and the scheduler's bookkeeping live in two files,
so frequent runtime writes never touch the plans.
"""

from __future__ import annotations

import logging
from typing import Any

from homeassistant.core import HomeAssistant
from homeassistant.helpers.storage import Store
from homeassistant.util import dt as dt_util
import voluptuous as vol

from .const import (
    PRESENCE_AUTO,
    PRESENCE_MODES,
    RUNTIME_STORAGE_KEY,
    RUNTIME_STORAGE_VERSION,
    SAVE_DELAY,
    STORAGE_KEY,
    STORAGE_VERSION,
)
from .logic import ThermostatRecord
from .models import Boost, Settings, Zone, boost_from_dict, settings_from_dict, zone_from_dict

_LOGGER = logging.getLogger(__name__)


class ScheduleStore:
    """Plans, settings and runtime state."""

    def __init__(self, hass: HomeAssistant) -> None:
        self.hass = hass
        self._store: Store[dict[str, Any]] = Store(hass, STORAGE_VERSION, STORAGE_KEY)
        self._runtime_store: Store[dict[str, Any]] = Store(
            hass, RUNTIME_STORAGE_VERSION, RUNTIME_STORAGE_KEY
        )
        self.zones: dict[str, Zone] = {}
        self.boost = Boost()
        self.settings = Settings()
        self.active = False
        self.presence_mode = PRESENCE_AUTO
        self.records: dict[str, ThermostatRecord] = {}

    async def async_load(self) -> None:
        data = await self._store.async_load() or {}
        for raw in data.get("zones", []):
            try:
                zone = zone_from_dict(raw)
            except (vol.Invalid, KeyError, TypeError) as err:
                _LOGGER.error("Ignoring invalid stored zone %s: %s", raw.get("id"), err)
                continue
            if zone.id:
                self.zones[zone.id] = zone
        try:
            if "boost" in data:
                self.boost = boost_from_dict(data["boost"])
            if "settings" in data:
                self.settings = settings_from_dict(data["settings"])
        except vol.Invalid as err:
            _LOGGER.error("Ignoring invalid stored boost or settings: %s", err)
        self.active = bool(data.get("active", False))

        runtime = await self._runtime_store.async_load() or {}
        if runtime.get("presence_mode") in PRESENCE_MODES:
            self.presence_mode = runtime["presence_mode"]
        for entity_id, raw in (runtime.get("records") or {}).items():
            since = dt_util.parse_datetime(raw["manual_since"]) if raw.get("manual_since") else None
            self.records[entity_id] = ThermostatRecord(raw.get("last_applied"), since)

    def record(self, entity_id: str) -> ThermostatRecord:
        return self.records.setdefault(entity_id, ThermostatRecord())

    def async_schedule_save(self) -> None:
        self._store.async_delay_save(self._data_to_save, SAVE_DELAY)

    def async_schedule_runtime_save(self) -> None:
        self._runtime_store.async_delay_save(self._runtime_to_save, SAVE_DELAY)

    def _data_to_save(self) -> dict[str, Any]:
        return {
            "active": self.active,
            "settings": self.settings.as_dict(),
            "boost": self.boost.as_dict(),
            "zones": [zone.as_dict() for zone in self.zones.values()],
        }

    def _runtime_to_save(self) -> dict[str, Any]:
        thermostats = {t for zone in self.zones.values() for t in zone.thermostats}
        return {
            "presence_mode": self.presence_mode,
            "records": {
                entity_id: record.as_dict()
                for entity_id, record in self.records.items()
                if entity_id in thermostats
            },
        }

    async def async_flush(self) -> None:
        await self._store.async_save(self._data_to_save())
        await self._runtime_store.async_save(self._runtime_to_save())

    async def async_remove(self) -> None:
        await self._store.async_remove()
        await self._runtime_store.async_remove()
