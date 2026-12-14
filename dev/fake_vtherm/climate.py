"""Climate entities with VTherm's presets: none, frost, eco, comfort, boost."""

from __future__ import annotations

import random
from typing import Any

from homeassistant.components.climate import ClimateEntity, ClimateEntityFeature, HVACMode
from homeassistant.const import ATTR_TEMPERATURE, UnitOfTemperature

TEMPS = {"frost": 7.0, "eco": 18.0, "comfort": 21.0, "boost": 24.0}
ROOMS = [
    "Living room", "Kitchen", "Dining room", "Kids room 1", "Kids room 2",
    "Bedroom", "Office", "Bathroom", "Guest bath", "Hallway",
]


async def async_setup_platform(hass, config, async_add_entities, discovery_info=None) -> None:
    async_add_entities(FakeVTherm(room) for room in config.get("rooms", ROOMS))


class FakeVTherm(ClimateEntity):
    _attr_temperature_unit = UnitOfTemperature.CELSIUS
    _attr_hvac_modes = [HVACMode.HEAT, HVACMode.OFF]
    _attr_preset_modes = ["none", "frost", "eco", "comfort", "boost"]
    _attr_supported_features = (
        ClimateEntityFeature.TARGET_TEMPERATURE
        | ClimateEntityFeature.PRESET_MODE
        | ClimateEntityFeature.TURN_ON
        | ClimateEntityFeature.TURN_OFF
    )
    _attr_target_temperature_step = 0.5

    def __init__(self, room: str) -> None:
        self._attr_name = f"VTherm {room}"
        self._attr_unique_id = f"fake_vtherm_{room}"
        self._attr_hvac_mode = HVACMode.HEAT
        self._attr_preset_mode = "eco"
        self._attr_target_temperature = TEMPS["eco"]
        self._attr_current_temperature = round(random.uniform(18, 21.5), 1)

    @property
    def extra_state_attributes(self) -> dict[str, Any]:
        return {"is_ready": True}

    async def async_set_preset_mode(self, preset_mode: str) -> None:
        self._attr_preset_mode = preset_mode
        if preset_mode in TEMPS:
            self._attr_target_temperature = TEMPS[preset_mode]
        self.async_write_ha_state()

    async def async_set_temperature(self, **kwargs: Any) -> None:
        # Like VTherm: a manual temperature switches to preset none.
        self._attr_target_temperature = kwargs[ATTR_TEMPERATURE]
        self._attr_preset_mode = "none"
        self.async_write_ha_state()

    async def async_set_hvac_mode(self, hvac_mode: HVACMode) -> None:
        self._attr_hvac_mode = hvac_mode
        self.async_write_ha_state()
