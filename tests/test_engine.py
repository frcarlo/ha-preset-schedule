"""End to end: setup, transitions, manual changes, presence, dry run, entities, websocket."""

from __future__ import annotations

from datetime import timedelta
from typing import Any

from freezegun.api import FrozenDateTimeFactory
from homeassistant import config_entries
from homeassistant.const import EVENT_HOMEASSISTANT_STARTED, STATE_UNAVAILABLE
from homeassistant.core import CoreState, HomeAssistant, ServiceCall
from homeassistant.data_entry_flow import FlowResultType
from homeassistant.helpers import device_registry as dr, entity_registry as er
from homeassistant.setup import async_setup_component
from homeassistant.util import dt as dt_util
import pytest
from pytest_homeassistant_custom_component.common import MockConfigEntry, async_fire_time_changed

from custom_components.preset_schedule.const import DOMAIN
from custom_components.preset_schedule.panel import async_register_static_path

DAYS = ("mon", "tue", "wed", "thu", "fri", "sat", "sun")
PRESETS = ["none", "frost", "eco", "comfort", "boost"]


def day(*blocks: tuple[int, str]) -> list[dict[str, Any]]:
    return [{"start": start, "preset": preset} for start, preset in blocks]


LIVING = {
    "id": "living",
    "name": "Living",
    "thermostats": ["climate.living", "climate.kitchen"],
    "boost": True,
    "week": {d: day((0, "eco"), (450, "comfort"), (1350, "eco")) for d in DAYS},
}
BEDROOM = {
    "id": "bedroom",
    "name": "Bedroom",
    "thermostats": ["climate.bedroom"],
    "boost": False,
    "week": {d: day((0, "comfort"), (1380, "eco")) for d in DAYS},
}
BOOST = {"enabled": True, "week": {d: [{"start": 330, "end": 480}] for d in DAYS[:5]}}


class FakeThermostats:
    """climate.set_preset_mode that changes the fake state, and records calls."""

    def __init__(self, hass: HomeAssistant) -> None:
        self.hass = hass
        self.calls: list[tuple[str, str]] = []
        hass.services.async_register("climate", "set_preset_mode", self._handle)

    def set(self, entity_id: str, preset: str, state: str = "heat") -> None:
        self.hass.states.async_set(
            entity_id, state, {"preset_mode": preset, "preset_modes": PRESETS, "is_ready": True}
        )

    def preset(self, entity_id: str) -> str:
        return self.hass.states.get(entity_id).attributes["preset_mode"]

    async def _handle(self, call: ServiceCall) -> None:
        ids = call.data["entity_id"]
        for entity_id in [ids] if isinstance(ids, str) else ids:
            self.calls.append((entity_id, call.data["preset_mode"]))
            self.set(entity_id, call.data["preset_mode"])


@pytest.fixture
async def fake(hass: HomeAssistant) -> FakeThermostats:
    await hass.config.async_set_time_zone("Europe/Berlin")
    return FakeThermostats(hass)


async def advance(hass: HomeAssistant, freezer: FrozenDateTimeFactory, **delta: float) -> None:
    freezer.tick(timedelta(**delta))
    async_fire_time_changed(hass, dt_util.utcnow())
    await hass.async_block_till_done()


async def setup(
    hass: HomeAssistant,
    hass_storage: dict[str, Any],
    *,
    zones: list[dict[str, Any]] | None = None,
    active: bool = True,
    settings: dict[str, Any] | None = None,
) -> MockConfigEntry:
    hass_storage[DOMAIN] = {
        "version": 1,
        "minor_version": 1,
        "key": DOMAIN,
        "data": {
            "active": active,
            "settings": settings or {},
            "boost": BOOST,
            "zones": zones if zones is not None else [LIVING, BEDROOM],
        },
    }
    entry = MockConfigEntry(domain=DOMAIN, unique_id=DOMAIN, title="Preset Heating Schedule")
    entry.add_to_hass(hass)
    assert await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()
    return entry


def all_eco(fake: FakeThermostats) -> None:
    for entity_id in ("climate.living", "climate.kitchen", "climate.bedroom"):
        fake.set(entity_id, "eco")


async def test_config_flow_single_entry(hass: HomeAssistant) -> None:
    result = await hass.config_entries.flow.async_init(
        DOMAIN, context={"source": config_entries.SOURCE_USER}
    )
    assert result["type"] is FlowResultType.FORM
    result = await hass.config_entries.flow.async_configure(result["flow_id"], {})
    assert result["type"] is FlowResultType.CREATE_ENTRY
    result = await hass.config_entries.flow.async_init(
        DOMAIN, context={"source": config_entries.SOURCE_USER}
    )
    assert result["type"] is FlowResultType.ABORT


async def test_sync_boost_and_transitions(
    hass: HomeAssistant, hass_storage, fake, freezer: FrozenDateTimeFactory
) -> None:
    freezer.move_to("2026-12-14 05:00:00+01:00")  # Monday
    all_eco(fake)
    await setup(hass, hass_storage)
    await advance(hass, freezer, seconds=3)
    # Sync: bedroom plan is comfort at 05:00.
    assert fake.calls == [("climate.bedroom", "comfort")]

    fake.calls.clear()
    await advance(hass, freezer, minutes=30)  # 05:30 boost window
    assert sorted(fake.calls) == [("climate.kitchen", "boost"), ("climate.living", "boost")]

    fake.calls.clear()
    await advance(hass, freezer, hours=2)  # 07:30: plan turns comfort, boost still on
    assert fake.calls == []

    await advance(hass, freezer, minutes=30)  # 08:00 boost ends
    assert sorted(fake.calls) == [("climate.kitchen", "comfort"), ("climate.living", "comfort")]

    fake.calls.clear()
    await advance(hass, freezer, hours=14, minutes=30)  # 22:30
    assert sorted(fake.calls) == [("climate.kitchen", "eco"), ("climate.living", "eco")]
    assert hass.states.get("sensor.living_preset").state == "eco"
    assert hass.states.get("sensor.bedroom_preset").state == "comfort"


async def test_manual_holds_full_time_across_block_change(
    hass: HomeAssistant, hass_storage, fake, freezer: FrozenDateTimeFactory
) -> None:
    freezer.move_to("2026-12-14 21:30:00+01:00")
    for entity_id in ("climate.living", "climate.kitchen", "climate.bedroom"):
        fake.set(entity_id, "comfort")
    await setup(hass, hass_storage)
    await advance(hass, freezer, seconds=3)
    assert fake.calls == []

    fake.set("climate.living", "none")  # turned by hand at 21:30
    await hass.async_block_till_done()
    await advance(hass, freezer, hours=1)  # 22:30 block change
    assert fake.calls == [("climate.kitchen", "eco")]
    assert fake.preset("climate.living") == "none"
    attrs = hass.states.get("sensor.living_preset").attributes
    assert attrs["manual"] == ["climate.living"]

    fake.calls.clear()
    await advance(hass, freezer, minutes=59)  # 23:29, bedroom went eco at 23:00
    assert fake.calls == [("climate.bedroom", "eco")]
    fake.calls.clear()
    await advance(hass, freezer, minutes=1)  # 23:30, two hours after the change
    assert fake.calls == [("climate.living", "eco")]


async def test_kept_frost_and_back_to_schedule(
    hass: HomeAssistant, hass_storage, fake, freezer: FrozenDateTimeFactory
) -> None:
    freezer.move_to("2026-12-14 21:00:00+01:00")
    for entity_id in ("climate.living", "climate.kitchen", "climate.bedroom"):
        fake.set(entity_id, "comfort")
    await setup(hass, hass_storage)
    await advance(hass, freezer, seconds=3)
    fake.set("climate.living", "frost")  # window open for airing, set on purpose
    await hass.async_block_till_done()
    await advance(hass, freezer, hours=1, minutes=30)  # 22:30
    assert fake.calls == [("climate.kitchen", "eco")]
    assert fake.preset("climate.living") == "frost"
    assert hass.states.get("sensor.living_preset").attributes["kept"] == ["climate.living"]

    fake.calls.clear()
    await hass.services.async_call(
        "button", "press", {"entity_id": "button.living_back_to_schedule"}, blocking=True
    )
    await hass.async_block_till_done()
    assert fake.calls == [("climate.living", "eco")]

    # A manual change ends with the service too.
    fake.calls.clear()
    fake.set("climate.kitchen", "none")
    await hass.async_block_till_done()
    await hass.services.async_call(
        DOMAIN, "resume", {"entity_id": "climate.kitchen"}, blocking=True
    )
    assert fake.calls == [("climate.kitchen", "eco")]


async def test_thermostat_back_from_unavailable(
    hass: HomeAssistant, hass_storage, fake, freezer: FrozenDateTimeFactory
) -> None:
    freezer.move_to("2026-12-14 22:00:00+01:00")
    for entity_id in ("climate.living", "climate.kitchen", "climate.bedroom"):
        fake.set(entity_id, "comfort")
    await setup(hass, hass_storage)
    await advance(hass, freezer, seconds=3)
    hass.states.async_set("climate.living", STATE_UNAVAILABLE, {})
    await advance(hass, freezer, minutes=30)  # 22:30 passes while it is away
    assert fake.calls == [("climate.kitchen", "eco")]

    fake.calls.clear()
    fake.set("climate.living", "comfort")
    await advance(hass, freezer, seconds=30)
    assert fake.calls == []
    await advance(hass, freezer, seconds=31)
    assert fake.calls == [("climate.living", "eco")]


async def test_sync_after_home_assistant_start(
    hass: HomeAssistant, hass_storage, fake, freezer: FrozenDateTimeFactory
) -> None:
    freezer.move_to("2026-12-14 12:00:00+01:00")
    hass.set_state(CoreState.not_running)
    all_eco(fake)
    fake.set("climate.kitchen", "boost")  # someone wanted it warm, keep it
    await setup(hass, hass_storage)
    hass.bus.async_fire(EVENT_HOMEASSISTANT_STARTED)
    await hass.async_block_till_done()
    await advance(hass, freezer, seconds=110)
    assert fake.calls == []
    await advance(hass, freezer, seconds=11)
    assert sorted(fake.calls) == [("climate.bedroom", "comfort"), ("climate.living", "comfort")]


async def test_presence_away_and_back(
    hass: HomeAssistant, hass_storage, fake, freezer: FrozenDateTimeFactory
) -> None:
    freezer.move_to("2026-12-14 12:00:00+01:00")
    for entity_id in ("climate.living", "climate.kitchen", "climate.bedroom"):
        fake.set(entity_id, "comfort")
    hass.states.async_set("person.one", "home")
    hass.states.async_set("person.two", "home")
    hass.states.async_set("person.no_tracker", "unknown")
    await setup(
        hass,
        hass_storage,
        settings={"persons": ["person.one", "person.two", "person.no_tracker"]},
    )
    await advance(hass, freezer, seconds=3)
    hass.states.async_set("person.one", "not_home")
    await advance(hass, freezer, minutes=5)
    hass.states.async_set("person.two", "Work")
    await advance(hass, freezer, minutes=9)
    assert fake.calls == []
    assert hass.states.get("sensor.preset_heating_schedule_presence").state == "home"
    await advance(hass, freezer, minutes=1, seconds=1)
    assert sorted(fake.calls) == [
        ("climate.bedroom", "eco"),
        ("climate.kitchen", "eco"),
        ("climate.living", "eco"),
    ]
    assert hass.states.get("sensor.preset_heating_schedule_presence").state == "away"

    fake.calls.clear()
    hass.states.async_set("person.two", "home")
    await hass.async_block_till_done()
    assert len(fake.calls) == 3
    assert {preset for _, preset in fake.calls} == {"comfort"}

    # Forced away through the select.
    fake.calls.clear()
    await hass.services.async_call(
        "select",
        "select_option",
        {"entity_id": "select.preset_heating_schedule_presence_mode", "option": "away"},
        blocking=True,
    )
    await hass.async_block_till_done()
    assert {preset for _, preset in fake.calls} == {"eco"}


async def ws_client(hass: HomeAssistant, hass_ws_client):
    """Websocket client, after the panel's dependencies are set up.

    The test client starts the HTTP server and freezes its routes; Home Assistant's
    own server allows routes after start, so this is only needed in tests.
    """
    assert await async_setup_component(hass, "panel_custom", {})
    await async_register_static_path(hass)
    return await hass_ws_client(hass)


async def test_dry_run_then_control_on(
    hass: HomeAssistant, hass_storage, fake, freezer: FrozenDateTimeFactory, hass_ws_client
) -> None:
    # Log in before moving the clock, or the token is not valid yet.
    client = await ws_client(hass, hass_ws_client)
    freezer.move_to("2026-12-14 12:00:00+01:00")
    all_eco(fake)
    await setup(hass, hass_storage, active=False)
    await advance(hass, freezer, seconds=3)
    assert fake.calls == []
    await client.send_json_auto_id({"type": f"{DOMAIN}/subscribe"})
    assert (await client.receive_json())["success"]
    state = (await client.receive_json())["event"]
    assert state["active"] is False
    assert state["thermostats"]["climate.living"]["would_set"] == "comfort"
    assert state["zones"][0]["status"]["next_change"].startswith("2026-12-14T22:30")
    assert state["zones"][0]["status"]["next_preset"] == "eco"

    await hass.services.async_call(
        "switch",
        "turn_on",
        {"entity_id": "switch.preset_heating_schedule_control_thermostats"},
        blocking=True,
    )
    await hass.async_block_till_done()
    assert len(fake.calls) == 3


async def test_zone_switch_off_leaves_zone_alone(
    hass: HomeAssistant, hass_storage, fake, freezer: FrozenDateTimeFactory
) -> None:
    freezer.move_to("2026-12-14 22:00:00+01:00")
    for entity_id in ("climate.living", "climate.kitchen", "climate.bedroom"):
        fake.set(entity_id, "comfort")
    await setup(hass, hass_storage)
    await advance(hass, freezer, seconds=3)
    await hass.services.async_call(
        "switch", "turn_off", {"entity_id": "switch.living_schedule"}, blocking=True
    )
    await advance(hass, freezer, minutes=30)
    assert fake.calls == []


# The schedule helpers keep their own timer for their next block.
@pytest.mark.parametrize("expected_lingering_timers", [True])
async def test_websocket_edit_and_import(
    hass: HomeAssistant, hass_storage, fake, freezer: FrozenDateTimeFactory, hass_ws_client
) -> None:
    client = await ws_client(hass, hass_ws_client)
    freezer.move_to("2026-12-14 12:00:00+01:00")
    all_eco(fake)
    fake.set("climate.office", "eco")
    assert await async_setup_component(
        hass,
        "schedule",
        {
            "schedule": {
                "heating_office": {
                    "name": "Heizplan Office",
                    "monday": [{"from": "08:00:00", "to": "17:00:00"}],
                },
                "heating_boost": {
                    "name": "Heating boost",
                    "tuesday": [{"from": "06:00:00", "to": "07:00:00"}],
                },
            }
        },
    )
    entry = await setup(hass, hass_storage, zones=[])
    await advance(hass, freezer, seconds=3)

    # Invalid plan is refused.
    await client.send_json_auto_id(
        {"type": f"{DOMAIN}/zone/save", "zone": {"name": "Bad", "week": {"mon": []}}}
    )
    assert (await client.receive_json())["error"]["code"] == "invalid_format"

    await client.send_json_auto_id(
        {
            "type": f"{DOMAIN}/import",
            "zones": [{"schedule": "schedule.heating_office", "thermostats": ["climate.office"]}],
            "boost_schedule": "schedule.heating_boost",
        }
    )
    result = await client.receive_json()
    assert result["success"], result
    assert result["result"] == {"zones": ["office"], "boost": True}
    await hass.async_block_till_done()
    await advance(hass, freezer, seconds=3)
    assert ("climate.office", "comfort") in fake.calls
    assert hass.states.get("sensor.office_preset").state == "comfort"

    engine = entry.runtime_data
    office = engine.zones["office"]
    assert [(b.start, b.preset) for b in office.week["mon"]] == [
        (0, "eco"),
        (480, "comfort"),
        (1020, "eco"),
    ]
    assert [(i.start, i.end) for i in engine.boost.week["tue"]] == [(360, 420)]

    # A thermostat can only be in one zone.
    await client.send_json_auto_id(
        {"type": f"{DOMAIN}/zone/save", "zone": {"name": "Other", "thermostats": ["climate.office"]}}
    )
    assert (await client.receive_json())["error"]["code"] == "home_assistant_error"

    # Edit the plan: eco all Monday.
    zone = office.as_dict()
    zone["week"]["mon"] = [{"start": 0, "preset": "eco"}]
    fake.calls.clear()
    await client.send_json_auto_id({"type": f"{DOMAIN}/zone/save", "zone": zone})
    assert (await client.receive_json())["success"]
    await hass.async_block_till_done()
    assert fake.calls == [("climate.office", "eco")]

    await client.send_json_auto_id(
        {"type": f"{DOMAIN}/settings/save", "settings": {"manual_minutes": 60}}
    )
    assert (await client.receive_json())["success"]
    assert entry.runtime_data.settings.manual_minutes == 60

    await client.send_json_auto_id({"type": f"{DOMAIN}/zone/delete", "zone_id": "office"})
    assert (await client.receive_json())["success"]
    await hass.async_block_till_done()
    # Entities and device go without reloading the entry.
    assert hass.states.get("sensor.office_preset") is None
    assert er.async_get(hass).async_get("switch.office_schedule") is None
    assert "office" not in entry.runtime_data.zones
    assert entry.state is config_entries.ConfigEntryState.LOADED

    # Renaming renames the device.
    await client.send_json_auto_id(
        {"type": f"{DOMAIN}/zone/save", "zone": {"name": "Hall", "thermostats": []}}
    )
    hall = (await client.receive_json())["result"]
    hall["name"] = "Hallway"
    await client.send_json_auto_id({"type": f"{DOMAIN}/zone/save", "zone": hall})
    assert (await client.receive_json())["success"]
    device = dr.async_get(hass).async_get_device_by_identifier(
        (DOMAIN, f"{entry.entry_id}_hall"), entry.entry_id
    )
    assert device.name == "Hallway"
    assert hass.states.get("sensor.hall_preset") is not None


async def test_storage_survives_reload(
    hass: HomeAssistant, hass_storage, fake, freezer: FrozenDateTimeFactory
) -> None:
    freezer.move_to("2026-12-14 12:00:00+01:00")
    all_eco(fake)
    entry = await setup(hass, hass_storage)
    await advance(hass, freezer, seconds=3)
    fake.set("climate.living", "none")
    await hass.async_block_till_done()
    await hass.config_entries.async_reload(entry.entry_id)
    await hass.async_block_till_done()
    runtime = hass_storage[f"{DOMAIN}.runtime"]["data"]
    assert runtime["records"]["climate.living"]["manual_since"].startswith("2026-12-14T12:00")
    assert hass_storage[DOMAIN]["data"]["zones"][0]["id"] == "living"
    assert entry.runtime_data.store.records["climate.living"].manual_since is not None
