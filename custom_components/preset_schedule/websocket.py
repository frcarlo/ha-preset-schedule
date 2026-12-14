"""Websocket API used by the panel."""

from __future__ import annotations

from collections.abc import Awaitable, Callable
from typing import Any

from homeassistant.components import websocket_api
from homeassistant.core import HomeAssistant, callback
from homeassistant.exceptions import HomeAssistantError
from homeassistant.helpers import config_validation as cv
from homeassistant.helpers.dispatcher import async_dispatcher_connect
import voluptuous as vol

from .const import DOMAIN, PRESENCE_MODES, SIGNAL_UPDATED
from .engine import ScheduleEngine
from .models import boost_from_dict, settings_from_dict, zone_from_dict


@callback
def async_setup_websocket(hass: HomeAssistant) -> None:
    for command in (
        ws_subscribe,
        ws_save_zone,
        ws_delete_zone,
        ws_save_boost,
        ws_save_settings,
        ws_resume,
        ws_set_presence,
        ws_set_active,
        ws_set_boost_enabled,
        ws_set_zone_enabled,
        ws_import,
    ):
        websocket_api.async_register_command(hass, command)


def get_engine(hass: HomeAssistant) -> ScheduleEngine | None:
    entries = hass.config_entries.async_loaded_entries(DOMAIN)
    return entries[0].runtime_data if entries else None


@websocket_api.websocket_command({vol.Required("type"): f"{DOMAIN}/subscribe"})
@callback
def ws_subscribe(
    hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict[str, Any]
) -> None:
    """Send the full state now and whenever it changes."""
    if (engine := get_engine(hass)) is None:
        connection.send_error(msg["id"], "not_loaded", "Preset Heating Schedule is not loaded")
        return

    @callback
    def _send() -> None:
        # Look the engine up again: the entry may have been reloaded.
        if (current := get_engine(hass)) is not None:
            connection.send_message(websocket_api.event_message(msg["id"], current.as_dict()))

    connection.subscriptions[msg["id"]] = async_dispatcher_connect(hass, SIGNAL_UPDATED, _send)
    connection.send_result(msg["id"])
    connection.send_message(websocket_api.event_message(msg["id"], engine.as_dict()))


async def _run(
    hass: HomeAssistant,
    connection: websocket_api.ActiveConnection,
    msg: dict[str, Any],
    action: Callable[[ScheduleEngine], Awaitable[Any]],
) -> None:
    if (engine := get_engine(hass)) is None:
        connection.send_error(msg["id"], "not_loaded", "Preset Heating Schedule is not loaded")
        return
    try:
        result = await action(engine)
    except vol.Invalid as err:
        connection.send_error(msg["id"], "invalid_format", str(err))
    except HomeAssistantError as err:
        connection.send_error(msg["id"], "home_assistant_error", str(err))
    else:
        connection.send_result(msg["id"], result)


@websocket_api.websocket_command(
    {vol.Required("type"): f"{DOMAIN}/zone/save", vol.Required("zone"): dict}
)
@websocket_api.require_admin
@websocket_api.async_response
async def ws_save_zone(
    hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict[str, Any]
) -> None:
    """Add a zone (no id) or replace one."""

    async def action(engine: ScheduleEngine) -> dict[str, Any]:
        return (await engine.async_save_zone(zone_from_dict(msg["zone"]))).as_dict()

    await _run(hass, connection, msg, action)


@websocket_api.websocket_command(
    {vol.Required("type"): f"{DOMAIN}/zone/delete", vol.Required("zone_id"): str}
)
@websocket_api.require_admin
@websocket_api.async_response
async def ws_delete_zone(
    hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict[str, Any]
) -> None:
    async def action(engine: ScheduleEngine) -> None:
        await engine.async_delete_zone(msg["zone_id"])

    await _run(hass, connection, msg, action)


@websocket_api.websocket_command(
    {vol.Required("type"): f"{DOMAIN}/boost/save", vol.Required("boost"): dict}
)
@websocket_api.require_admin
@websocket_api.async_response
async def ws_save_boost(
    hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict[str, Any]
) -> None:
    async def action(engine: ScheduleEngine) -> None:
        await engine.async_save_boost(boost_from_dict(msg["boost"]))

    await _run(hass, connection, msg, action)


@websocket_api.websocket_command(
    {vol.Required("type"): f"{DOMAIN}/settings/save", vol.Required("settings"): dict}
)
@websocket_api.require_admin
@websocket_api.async_response
async def ws_save_settings(
    hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict[str, Any]
) -> None:
    async def action(engine: ScheduleEngine) -> None:
        await engine.async_save_settings(settings_from_dict(msg["settings"], engine.settings))

    await _run(hass, connection, msg, action)


@websocket_api.websocket_command(
    {
        vol.Required("type"): f"{DOMAIN}/resume",
        vol.Optional("zone_id"): str,
        vol.Optional("entity_id"): cv.entity_id,
    }
)
@websocket_api.async_response
async def ws_resume(
    hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict[str, Any]
) -> None:
    """Back to the schedule for a thermostat, a zone or everything."""

    async def action(engine: ScheduleEngine) -> None:
        await engine.async_resume(msg.get("zone_id"), msg.get("entity_id"))

    await _run(hass, connection, msg, action)


@websocket_api.websocket_command(
    {vol.Required("type"): f"{DOMAIN}/presence/set", vol.Required("mode"): vol.In(PRESENCE_MODES)}
)
@websocket_api.async_response
async def ws_set_presence(
    hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict[str, Any]
) -> None:
    async def action(engine: ScheduleEngine) -> None:
        await engine.async_set_presence_mode(msg["mode"])

    await _run(hass, connection, msg, action)


@websocket_api.websocket_command(
    {vol.Required("type"): f"{DOMAIN}/active/set", vol.Required("active"): bool}
)
@websocket_api.require_admin
@websocket_api.async_response
async def ws_set_active(
    hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict[str, Any]
) -> None:
    async def action(engine: ScheduleEngine) -> None:
        await engine.async_set_active(msg["active"])

    await _run(hass, connection, msg, action)


@websocket_api.websocket_command(
    {vol.Required("type"): f"{DOMAIN}/boost/enabled", vol.Required("enabled"): bool}
)
@websocket_api.async_response
async def ws_set_boost_enabled(
    hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict[str, Any]
) -> None:
    async def action(engine: ScheduleEngine) -> None:
        await engine.async_set_boost_enabled(msg["enabled"])

    await _run(hass, connection, msg, action)


@websocket_api.websocket_command(
    {
        vol.Required("type"): f"{DOMAIN}/zone/enabled",
        vol.Required("zone_id"): str,
        vol.Required("enabled"): bool,
    }
)
@websocket_api.async_response
async def ws_set_zone_enabled(
    hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict[str, Any]
) -> None:
    async def action(engine: ScheduleEngine) -> None:
        await engine.async_set_zone_enabled(msg["zone_id"], msg["enabled"])

    await _run(hass, connection, msg, action)


IMPORT_ZONE = vol.Schema(
    {
        vol.Required("schedule"): cv.entity_domain("schedule"),
        vol.Optional("name"): str,
        vol.Optional("icon"): str,
        vol.Optional("thermostats"): [cv.entity_domain("climate")],
        vol.Optional("boost"): bool,
    }
)


@websocket_api.websocket_command(
    {
        vol.Required("type"): f"{DOMAIN}/import",
        vol.Required("zones"): [IMPORT_ZONE],
        vol.Optional("boost_schedule"): vol.Any(None, cv.entity_domain("schedule")),
    }
)
@websocket_api.require_admin
@websocket_api.async_response
async def ws_import(
    hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict[str, Any]
) -> None:
    """Take plans over from schedule helpers."""

    async def action(engine: ScheduleEngine) -> dict[str, Any]:
        return await engine.async_import(msg["zones"], msg.get("boost_schedule"))

    await _run(hass, connection, msg, action)
