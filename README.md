# Preset Heating Schedule

Weekly heating plans for Home Assistant that switch thermostat **presets** per zone instead of setting
temperatures. It was made for [Versatile Thermostat](https://github.com/jmcollin78/versatile_thermostat) (VTherm),
where the temperatures live in the thermostat's presets (`frost`, `eco`, `comfort`, `boost`) and a plan only has to
say which preset is on. It works with any `climate` entity that has preset modes.

A sidebar panel shows each zone's week as a timeline, in steps of 15 minutes.

## Features

- **Zones**: one plan for several thermostats (for example living room, dining room and kitchen).
- **Blocks choose a preset**, not a temperature: frost, eco, comfort or boost. Each day is a run of blocks from 00:00 to 24:00.
- **Boost window**: a shared weekly window (for example Mon–Fri 05:30–08:00). Zones that take part run on boost in it,
  over their eco and comfort blocks; frost blocks stay frost. When the window ends, the zone goes back to its plan.
- **Manual changes**: when a thermostat is turned by hand (VTherm switches to preset `none`), it is left alone for a
  set time (default 2 hours), even across block changes, and then goes back to the plan.
- **Kept presets**: frost or boost that someone else chose (by hand, an automation, VTherm's own timed preset) is not
  overwritten. It stays until *Back to schedule*.
- **Back to schedule** per thermostat, per zone (button entity) or for everything (action).
- **Away**: when all chosen persons are away (after a delay, default 10 minutes), every zone runs at most on eco
  (or frost, if you choose). When someone comes home, the plan is back at once. Persons whose location is unknown do
  not count. A select entity forces home or away, for example on holiday.
- **After a restart**, and when a thermostat comes back after being unavailable, it is set to the plan's preset
  (keeping manual and kept presets).
- **Dry run**: with *Control thermostats* off nothing is set; the panel shows what would be set. Use it to compare
  with an existing automation before switching over.
- **Import from schedule helpers**: each `schedule` helper becomes a zone (inside a block comfort, outside eco), and
  one helper can become the boost window.

## Installation

HACS: add this repository as a custom repository (type *Integration*), install *Preset Heating Schedule*, restart Home
Assistant, then add the integration under *Settings → Devices & services*. Manually: copy
`custom_components/preset_schedule` into your `config/custom_components` and restart.

Then open **Heating schedule** in the sidebar, add zones (or import schedule helpers), pick the thermostats of each
zone, check the plans in dry run, and turn on **Control thermostats**.

## Entities

| Entity | What it does |
| --- | --- |
| `switch.…_control_thermostats` | Off: dry run, nothing is set. |
| `switch.…_boost_window` | Turns the boost window on or off (for example in school holidays). |
| `select.…_presence_mode` | Automatic, home or away. |
| `sensor.…_presence` | Home or away, as the scheduler sees it. |
| `sensor.<zone>_preset` | The preset the zone wants now; attributes `next_change`, `next_preset`, `manual`, `kept`. |
| `switch.<zone>_schedule` | Off: the zone's thermostats are left alone. |
| `button.<zone>_back_to_schedule` | Ends manual and kept presets in the zone. |

## Actions

- `preset_schedule.resume`: back to schedule for a `zone_id`, an `entity_id`, or everything.
- `preset_schedule.import_schedules`: create or update zones from schedule helpers, for example

  ```yaml
  action: preset_schedule.import_schedules
  data:
    zones:
      - schedule: schedule.heating_living_area
        name: Living area
        thermostats: [climate.living_room, climate.kitchen]
        boost: true
    boost_schedule: schedule.heating_boost_morning
  ```

## How it decides

The zone's wanted preset is worked out from three things, in this order:

1. Away: the plan's preset, at most the away preset.
2. Boost window, if the zone takes part and the block is eco or comfort: boost.
3. Otherwise the block's preset.

Thermostats are set when the wanted preset changes (block change, boost start or end, coming home, leaving), when the
plan is edited, after a restart and when a thermostat comes back. A thermostat on eco or comfort, or on a preset the
scheduler set itself, follows the plan. Preset `none` is a manual change. Frost or boost set by someone else is kept.

## Development

```bash
uv venv -p 3.14 .venv
uv pip install -p .venv/bin/python pytest-homeassistant-custom-component
.venv/bin/python -m pytest
```

The sidebar panel is built with [Lit](https://lit.dev). Its sources are in `frontend/src` (one module per component:
panel, zone card, week, dialog frame and the day, zone, settings and import editors). esbuild bundles them into
`custom_components/preset_schedule/frontend/preset-schedule-panel.js`, which is committed so HACS installs work
without a build. After changing the sources, rebuild and commit the bundle too; CI checks that it is up to date.

```bash
cd frontend
npm ci
npm run build   # or: npm run watch
```

`dev/run.sh` starts a local Home Assistant on <http://localhost:8124> with the integration and fake VTherm-like
thermostats (`dev/fake_vtherm`), with login bypassed for 127.0.0.1. It needs a few more packages in the venv
(`home-assistant-frontend`, `pyspeex-noise`, `pymicro-vad`, `hassil`, `home-assistant-intents`, in the versions of
Home Assistant's `package_constraints.txt`).

## License

MIT
