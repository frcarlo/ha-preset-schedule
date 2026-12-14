"""Actions."""

from __future__ import annotations

from homeassistant.core import HomeAssistant, ServiceCall, SupportsResponse, callback
from homeassistant.exceptions import HomeAssistantError
from homeassistant.helpers import config_validation as cv
import voluptuous as vol

from .const import ATTR_ENTITY_ID, ATTR_ZONE_ID, DOMAIN
from .engine import ScheduleEngine
from .websocket import IMPORT_ZONE, get_engine

SERVICE_RESUME = "resume"
SERVICE_IMPORT = "import_schedules"

RESUME_SCHEMA = vol.Schema(
    {vol.Optional(ATTR_ZONE_ID): cv.string, vol.Optional(ATTR_ENTITY_ID): cv.entity_id}
)
IMPORT_SCHEMA = vol.Schema(
    {
        vol.Required("zones"): [IMPORT_ZONE],
        vol.Optional("boost_schedule"): cv.entity_domain("schedule"),
    }
)


def _engine(hass: HomeAssistant) -> ScheduleEngine:
    if (engine := get_engine(hass)) is None:
        raise HomeAssistantError("Preset Heating Schedule is not loaded")
    return engine


@callback
def async_setup_services(hass: HomeAssistant) -> None:
    async def resume(call: ServiceCall) -> None:
        await _engine(hass).async_resume(call.data.get(ATTR_ZONE_ID), call.data.get(ATTR_ENTITY_ID))

    async def import_schedules(call: ServiceCall) -> dict:
        return await _engine(hass).async_import(call.data["zones"], call.data.get("boost_schedule"))

    hass.services.async_register(DOMAIN, SERVICE_RESUME, resume, schema=RESUME_SCHEMA)
    hass.services.async_register(
        DOMAIN,
        SERVICE_IMPORT,
        import_schedules,
        schema=IMPORT_SCHEMA,
        supports_response=SupportsResponse.OPTIONAL,
    )
