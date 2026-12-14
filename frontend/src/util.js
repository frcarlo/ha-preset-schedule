// Shared constants and helpers of the panel.

export const DOMAIN = "preset_schedule";
export const DAYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"];
export const PRESETS = ["frost", "eco", "comfort", "boost"];
export const SLOT = 15;
export const DAY_MIN = 1440;
export const TICKS = [0, 3, 6, 9, 12, 15, 18, 21, 24];

export const hhmm = (minute) =>
  `${String(Math.floor(minute / 60)).padStart(2, "0")}:${String(minute % 60).padStart(2, "0")}`;

export const toMinute = (text) => {
  const [h, m] = String(text).split(":").map(Number);
  return Number.isFinite(h) && Number.isFinite(m) ? h * 60 + m : null;
};

export const snap = (minute) => Math.round(minute / SLOT) * SLOT;

export const clone = (value) => JSON.parse(JSON.stringify(value));

export const pct = (minute) => `${(minute / DAY_MIN) * 100}%`;

export const blockEnd = (blocks, index) => (index + 1 < blocks.length ? blocks[index + 1].start : DAY_MIN);

// Sort, drop duplicates at the same start, merge neighbours with the same preset.
export const normalize = (blocks) => {
  const byStart = new Map();
  for (const b of blocks) byStart.set(b.start, { ...b });
  const sorted = [...byStart.values()].sort((a, b) => a.start - b.start);
  const out = [];
  for (const b of sorted) {
    if (out.length && out[out.length - 1].preset === b.preset) continue;
    out.push(b);
  }
  if (!out.length || out[0].start !== 0) out.unshift({ start: 0, preset: out[0]?.preset ?? "eco" });
  return out;
};

// Boost intervals <-> blocks of "boost" / "off", so one editor serves both.
export const intervalsToBlocks = (intervals) => {
  const blocks = [{ start: 0, preset: "off" }];
  for (const i of intervals) {
    blocks.push({ start: i.start, preset: "boost" });
    if (i.end < DAY_MIN) blocks.push({ start: i.end, preset: "off" });
  }
  return normalize(blocks);
};

export const blocksToIntervals = (blocks) => {
  const out = [];
  blocks.forEach((b, i) => {
    if (b.preset === "boost") out.push({ start: b.start, end: blockEnd(blocks, i) });
  });
  return out;
};

// Now in Home Assistant's time zone: weekday (0 = Monday) and minute of day.
export const nowIn = (timeZone) => {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone, weekday: "short", hour: "2-digit", minute: "2-digit", hourCycle: "h23",
  }).formatToParts(new Date());
  const get = (type) => parts.find((p) => p.type === type)?.value;
  return {
    day: ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].indexOf(get("weekday")),
    minute: Number(get("hour")) * 60 + Number(get("minute")),
  };
};

// "18:30" today, "Sat 23:00" on another day.
export const formatTime = (hass, iso) => {
  if (!iso) return "";
  const date = new Date(iso);
  const tz = hass?.config?.time_zone;
  const lang = hass?.language || "en";
  const time = date.toLocaleTimeString(lang, { timeZone: tz, hour: "2-digit", minute: "2-digit" });
  const day = (d) => d.toLocaleDateString("en-CA", { timeZone: tz });
  if (day(date) === day(new Date())) return time;
  return `${date.toLocaleDateString(lang, { timeZone: tz, weekday: "short" })} ${time}`;
};

// Area name first: VTherm entities are often all called "Heating".
export const thermostatName = (hass, entityId) => {
  const entry = hass.entities?.[entityId];
  const device = entry?.device_id ? hass.devices?.[entry.device_id] : null;
  const areaId = entry?.area_id || device?.area_id;
  if (areaId && hass.areas?.[areaId]) return hass.areas[areaId].name;
  if (device) return device.name_by_user || device.name;
  return hass.states[entityId]?.attributes.friendly_name || entityId;
};

export const fire = (node, type, detail = {}) =>
  node.dispatchEvent(new CustomEvent(type, { detail, bubbles: true, composed: true }));

export const toast = (node, message) => fire(node, "hass-notification", { message });

// Websocket call that shows the error as a toast and rethrows it.
export const callWS = async (node, hass, message) => {
  try {
    return await hass.callWS(message);
  } catch (err) {
    toast(node, err.message || String(err));
    throw err;
  }
};

export const define = (name, element) => {
  // A newer script loaded into an open page (after an update) cannot redefine
  // the element; the page picks up the new version on its next reload.
  if (!customElements.get(name)) customElements.define(name, element);
};
