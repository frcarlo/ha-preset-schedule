"""Constants for Preset Heating Schedule."""

from __future__ import annotations

DOMAIN = "preset_schedule"
TITLE = "Preset Heating Schedule"

STORAGE_KEY = DOMAIN
STORAGE_VERSION = 1
RUNTIME_STORAGE_KEY = f"{DOMAIN}.runtime"
RUNTIME_STORAGE_VERSION = 1
SAVE_DELAY = 5

SIGNAL_UPDATED = f"{DOMAIN}_updated"

PANEL_URL_PATH = "preset-schedule"
PANEL_COMPONENT = "preset-schedule-panel"
PANEL_FILENAME = "preset-schedule-panel.js"
PANEL_ICON = "mdi:radiator"
STATIC_URL = f"/{DOMAIN}_static"

WEEKDAYS = ("mon", "tue", "wed", "thu", "fri", "sat", "sun")
SLOT_MINUTES = 15
MINUTES_PER_DAY = 24 * 60

PRESET_NONE = "none"
PRESET_FROST = "frost"
PRESET_ECO = "eco"
PRESET_COMFORT = "comfort"
PRESET_BOOST = "boost"
# Presets a block can choose, lowest to highest.
PLAN_PRESETS = (PRESET_FROST, PRESET_ECO, PRESET_COMFORT, PRESET_BOOST)
# Presets the schedule may replace even when it did not set them itself.
FOLLOWING_PRESETS = (PRESET_ECO, PRESET_COMFORT)

PRESENCE_AUTO = "auto"
PRESENCE_HOME = "home"
PRESENCE_AWAY = "away"
PRESENCE_MODES = (PRESENCE_AUTO, PRESENCE_HOME, PRESENCE_AWAY)

DEFAULT_MANUAL_MINUTES = 120
DEFAULT_AWAY_PRESET = PRESET_ECO
DEFAULT_AWAY_DELAY_MINUTES = 10
DEFAULT_START_DELAY_SECONDS = 120
# Wait this long after a thermostat comes back before syncing it.
RETURN_DELAY_SECONDS = 60
# Let changes that happen at the same moment settle before acting.
SETTLE_SECONDS = 2

ATTR_ZONE_ID = "zone_id"
ATTR_ENTITY_ID = "entity_id"
