// Preset Heating Schedule – sidebar panel.
// Plain web component, no build step. Talks to the integration over the
// websocket API (preset_schedule/*) and reads live thermostat states from hass.

const DOMAIN = "preset_schedule";
const DAYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"];
const PRESETS = ["frost", "eco", "comfort", "boost"];
const SLOT = 15;
const DAY_MIN = 1440;

const TEXT = {
  en: {
    title: "Heating schedule",
    presence: "Presence",
    auto: "Automatic",
    home: "Home",
    away: "Away",
    now_home: "Now: home",
    now_away: "Now: away",
    boost_window: "Boost window",
    boost_hint: "Zones that take part run on boost at these times (eco and comfort blocks).",
    control: "Control thermostats",
    dry_run: "Dry run: nothing is set. The panel shows what would be set.",
    not_ready: "Waiting for the thermostats after start…",
    settings: "Settings",
    add_zone: "Add zone",
    import: "Import schedule helpers",
    preset: { frost: "Frost", eco: "Eco", comfort: "Comfort", boost: "Boost", off: "Off", none: "Manual" },
    next: "from {time}: {preset}",
    resume: "Back to schedule",
    edit_zone: "Edit zone",
    manual_until: "manual until {time}",
    kept: "kept until back to schedule",
    unavailable: "unavailable",
    would_set: "would set {preset}",
    no_zones: "No zones yet. Add a zone or import the plans from schedule helpers.",
    no_thermostats: "No thermostats in this zone yet.",
    days: ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"],
    days_long: ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"],
    split: "Split",
    remove: "Remove",
    start: "Start",
    end: "End",
    copy_to: "Also apply to",
    weekdays: "Mon–Fri",
    weekend: "Sat–Sun",
    all: "All",
    save: "Save",
    cancel: "Cancel",
    close: "Close",
    delete_zone: "Delete zone",
    confirm_delete: "Delete zone {name}?",
    name: "Name",
    icon: "Icon",
    thermostats: "Thermostats",
    search: "Search",
    in_zone: "in {zone}",
    boost_part: "Takes part in the boost window",
    persons: "Persons for away",
    persons_hint: "Away when all selected persons are gone. Persons without location (unknown) do not count.",
    manual_minutes: "A manual change lasts (minutes)",
    away_preset: "Preset when away",
    away_delay: "Away only after (minutes)",
    start_delay: "Wait after Home Assistant starts (seconds)",
    import_intro: "Blocks become comfort, the time between them eco. If a zone with the same name exists, its plan is replaced. Thermostats are added in the zone afterwards.",
    boost_from: "Boost window from",
    none: "none",
    take_over: "Import",
    zone_name: "Zone name",
    editor_hint: "Drag the borders, double-click splits a block. Arrow keys move a selected border by 15 minutes.",
    day_hint: "Click a day to edit it",
    saved: "Saved",
  },
  de: {
    title: "Heizplan",
    presence: "Anwesenheit",
    auto: "Automatisch",
    home: "Zuhause",
    away: "Abwesend",
    now_home: "Gerade: zuhause",
    now_away: "Gerade: abwesend",
    boost_window: "Boost-Fenster",
    boost_hint: "Zonen mit Boost-Teilnahme laufen in diesen Zeiten auf Boost (Eco- und Komfort-Blöcke).",
    control: "Thermostate steuern",
    dry_run: "Probebetrieb: Es wird nichts gesetzt. Das Panel zeigt, was gesetzt würde.",
    not_ready: "Warte nach dem Start auf die Thermostate …",
    settings: "Einstellungen",
    add_zone: "Zone hinzufügen",
    import: "Zeitplan-Helfer übernehmen",
    preset: { frost: "Frost", eco: "Eco", comfort: "Komfort", boost: "Boost", off: "Aus", none: "Manuell" },
    next: "ab {time}: {preset}",
    resume: "Zum Plan zurück",
    edit_zone: "Zone bearbeiten",
    manual_until: "manuell bis {time}",
    kept: "bleibt bis „Zum Plan zurück“",
    unavailable: "nicht erreichbar",
    would_set: "würde {preset} setzen",
    no_zones: "Noch keine Zonen. Lege eine Zone an oder übernimm die Pläne aus Zeitplan-Helfern.",
    no_thermostats: "Diese Zone hat noch keine Thermostate.",
    days: ["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"],
    days_long: ["Montag", "Dienstag", "Mittwoch", "Donnerstag", "Freitag", "Samstag", "Sonntag"],
    split: "Teilen",
    remove: "Entfernen",
    start: "Beginn",
    end: "Ende",
    copy_to: "Auch übernehmen für",
    weekdays: "Mo–Fr",
    weekend: "Sa–So",
    all: "Alle",
    save: "Speichern",
    cancel: "Abbrechen",
    close: "Schließen",
    delete_zone: "Zone löschen",
    confirm_delete: "Zone {name} löschen?",
    name: "Name",
    icon: "Icon",
    thermostats: "Thermostate",
    search: "Suchen",
    in_zone: "in {zone}",
    boost_part: "Nimmt am Boost-Fenster teil",
    persons: "Personen für die Abwesenheit",
    persons_hint: "Abwesend, wenn alle ausgewählten Personen weg sind. Personen ohne Ortung (unbekannt) zählen nicht.",
    manual_minutes: "Manuelle Änderung gilt (Minuten)",
    away_preset: "Preset bei Abwesenheit",
    away_delay: "Abwesend erst nach (Minuten)",
    start_delay: "Nach dem HA-Start warten (Sekunden)",
    import_intro: "Blöcke werden zu Komfort, die Zeit dazwischen zu Eco. Gibt es schon eine Zone mit dem Namen, wird ihr Plan ersetzt. Thermostate trägst du danach in der Zone ein.",
    boost_from: "Boost-Fenster aus",
    none: "keins",
    take_over: "Übernehmen",
    zone_name: "Zonenname",
    editor_hint: "Grenzen ziehen, Doppelklick teilt einen Block. Pfeiltasten verschieben eine gewählte Grenze um 15 Minuten.",
    day_hint: "Tag anklicken zum Bearbeiten",
    saved: "Gespeichert",
  },
};

const esc = (value) =>
  String(value ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const hhmm = (minute) => `${String(Math.floor(minute / 60)).padStart(2, "0")}:${String(minute % 60).padStart(2, "0")}`;
const toMinute = (text) => {
  const [h, m] = String(text).split(":").map(Number);
  return Number.isFinite(h) && Number.isFinite(m) ? h * 60 + m : null;
};
const snap = (minute) => Math.round(minute / SLOT) * SLOT;
const clone = (value) => JSON.parse(JSON.stringify(value));
const TICKS = [0, 3, 6, 9, 12, 15, 18, 21, 24];

// Sort, drop duplicates at the same start, merge neighbours with the same preset.
const normalize = (blocks) => {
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
const intervalsToBlocks = (intervals) => {
  const blocks = [{ start: 0, preset: "off" }];
  for (const i of intervals) {
    blocks.push({ start: i.start, preset: "boost" });
    if (i.end < DAY_MIN) blocks.push({ start: i.end, preset: "off" });
  }
  return normalize(blocks);
};
const blocksToIntervals = (blocks) => {
  const out = [];
  blocks.forEach((b, i) => {
    if (b.preset === "boost") out.push({ start: b.start, end: i + 1 < blocks.length ? blocks[i + 1].start : DAY_MIN });
  });
  return out;
};

class PresetSchedulePanel extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: "open" });
    this._data = null;
    this._dialog = null;
    this._signature = "";
    const root = this.shadowRoot;
    root.addEventListener("click", (ev) => this._onClick(ev));
    root.addEventListener("change", (ev) => this._onChange(ev));
    root.addEventListener("input", (ev) => this._onInput(ev));
    root.addEventListener("pointerdown", (ev) => this._onPointerDown(ev));
    root.addEventListener("keydown", (ev) => this._onKeyDown(ev));
  }

  // ----------------------------------------------------------- HA plumbing

  set hass(hass) {
    const first = !this._hass;
    this._hass = hass;
    if (first) this._renderShell();
    this._subscribe();
    const signature = this._stateSignature();
    if (signature !== this._signature) {
      this._signature = signature;
      this._renderMain();
    }
  }

  get hass() {
    return this._hass;
  }

  set narrow(value) {
    this._narrow = value;
    this.toggleAttribute("narrow", !!value);
    const button = this.shadowRoot.querySelector("ha-menu-button");
    if (button) button.narrow = value;
  }

  set panel(value) {
    this._panel = value;
  }

  connectedCallback() {
    this._subscribe();
    this._clock = setInterval(() => this._renderMain(), 60000);
  }

  disconnectedCallback() {
    clearInterval(this._clock);
    if (this._unsub) {
      this._unsub.then((unsub) => unsub()).catch(() => {});
      this._unsub = null;
    }
  }

  _subscribe() {
    if (this._unsub || !this._hass || !this.isConnected) return;
    this._unsub = this._hass.connection.subscribeMessage(
      (data) => {
        this._data = data;
        this._error = null;
        this._renderMain();
      },
      { type: `${DOMAIN}/subscribe` }
    );
    this._unsub.catch((err) => {
      this._unsub = null;
      this._error = err.message || String(err);
      this._renderMain();
    });
  }

  // Re-render on hass updates only when something the panel shows changed.
  _stateSignature() {
    if (!this._data) return "";
    const ids = [...Object.keys(this._data.thermostats || {}), ...(this._data.settings?.persons || [])];
    return ids.map((id) => this._hass.states[id]?.last_updated || "").join("|") + this._hass.language;
  }

  get _t() {
    const lang = (this._hass?.locale?.language || this._hass?.language || "en").split("-")[0];
    return TEXT[lang] || TEXT.en;
  }

  _fmt(key, values = {}) {
    return String(this._t[key] ?? key).replace(/\{(\w+)\}/g, (_, k) => values[k] ?? "");
  }

  get _isAdmin() {
    return !!this._hass?.user?.is_admin;
  }

  async _call(message) {
    try {
      return await this._hass.callWS(message);
    } catch (err) {
      this._toast(err.message || String(err));
      throw err;
    }
  }

  _toast(message) {
    this.dispatchEvent(new CustomEvent("hass-notification", { detail: { message }, bubbles: true, composed: true }));
  }

  // Now in Home Assistant's time zone: weekday (0 = Monday) and minute of day.
  _now() {
    const parts = new Intl.DateTimeFormat("en-GB", {
      timeZone: this._hass?.config?.time_zone, weekday: "short", hour: "2-digit", minute: "2-digit", hourCycle: "h23",
    }).formatToParts(new Date());
    const get = (type) => parts.find((p) => p.type === type)?.value;
    return {
      day: ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].indexOf(get("weekday")),
      minute: Number(get("hour")) * 60 + Number(get("minute")),
    };
  }

  _time(iso) {
    if (!iso) return "";
    const date = new Date(iso);
    const tz = this._hass?.config?.time_zone;
    const lang = this._hass?.language || "en";
    const time = date.toLocaleTimeString(lang, { timeZone: tz, hour: "2-digit", minute: "2-digit" });
    const day = (d) => d.toLocaleDateString("en-CA", { timeZone: tz });
    if (day(date) === day(new Date())) return time;
    return `${date.toLocaleDateString(lang, { timeZone: tz, weekday: "short" })} ${time}`;
  }

  // Area name first: VTherm entities are often all called "Heating".
  _thermostatName(entityId) {
    const hass = this._hass;
    const entry = hass.entities?.[entityId];
    const device = entry?.device_id ? hass.devices?.[entry.device_id] : null;
    const areaId = entry?.area_id || device?.area_id;
    if (areaId && hass.areas?.[areaId]) return hass.areas[areaId].name;
    if (device) return device.name_by_user || device.name;
    return hass.states[entityId]?.attributes.friendly_name || entityId;
  }

  _presetLabel(preset) {
    return this._t.preset[preset] || preset || "–";
  }

  // ------------------------------------------------------------- rendering

  _renderShell() {
    this.shadowRoot.innerHTML = `
      <style>${STYLE}</style>
      <div class="toolbar"><ha-menu-button></ha-menu-button><div class="title"></div></div>
      <div class="content" id="main"></div>
      <div id="dialog"></div>`;
    const button = this.shadowRoot.querySelector("ha-menu-button");
    button.hass = this._hass;
    button.narrow = this._narrow;
  }

  _renderMain() {
    const root = this.shadowRoot.getElementById("main");
    if (!root || !this._hass) return;
    const t = this._t;
    this.shadowRoot.querySelector(".title").textContent = t.title;
    const menu = this.shadowRoot.querySelector("ha-menu-button");
    if (menu) menu.hass = this._hass;
    if (this._error && !this._data) {
      root.innerHTML = `<div class="banner error">${esc(this._error)}</div>`;
      return;
    }
    const data = this._data;
    if (!data) {
      root.innerHTML = `<div class="loading"></div>`;
      return;
    }
    const admin = this._isAdmin;
    const presence = data.presence;
    root.innerHTML = `
      ${!data.active ? `<div class="banner">${esc(t.dry_run)}</div>` : ""}
      ${data.active && !data.ready ? `<div class="banner">${esc(t.not_ready)}</div>` : ""}
      <section class="card top">
        <div class="row wrap">
          <div class="group">
            <span class="label">${esc(t.presence)}</span>
            <div class="segmented" role="radiogroup" aria-label="${esc(t.presence)}">
              ${["auto", "home", "away"].map((mode) => `
                <button role="radio" aria-checked="${presence.mode === mode}" class="${presence.mode === mode ? "on" : ""}"
                  data-action="presence" data-mode="${mode}">${esc(t[mode])}</button>`).join("")}
            </div>
            <span class="chip ${presence.away ? "away" : "home"}">
              <ha-icon icon="${presence.away ? "mdi:home-export-outline" : "mdi:home-account"}"></ha-icon>
              ${esc(presence.away ? t.now_away : t.now_home)}</span>
          </div>
          <div class="group">
            ${this._toggle("boost-enabled", data.boost.enabled, t.boost_window)}
            ${admin ? this._toggle("active", data.active, t.control) : ""}
          </div>
        </div>
        ${admin ? `
        <div class="row actions">
          <button class="text" data-action="add-zone"><ha-icon icon="mdi:plus"></ha-icon>${esc(t.add_zone)}</button>
          <button class="text" data-action="import"><ha-icon icon="mdi:import"></ha-icon>${esc(t.import)}</button>
          <button class="text" data-action="settings"><ha-icon icon="mdi:cog"></ha-icon>${esc(t.settings)}</button>
        </div>` : ""}
      </section>
      <div class="legend">
        ${PRESETS.map((p) => `<span><i class="swatch p-${p}"></i>${esc(this._presetLabel(p))}</span>`).join("")}
        <span><i class="swatch boost-stripe"></i>${esc(t.boost_window)}</span>
      </div>
      ${data.zones.length ? data.zones.map((zone) => this._zoneCard(zone, data)).join("") : `<div class="card empty">${esc(t.no_zones)}</div>`}
      ${this._boostCard(data)}`;
  }

  _toggle(action, on, label, extra = "") {
    return `<label class="toggle">
      <input type="checkbox" data-action="${action}" ${extra} ${on ? "checked" : ""}>
      <span class="track"><span class="thumb"></span></span>
      ${label ? `<span>${esc(label)}</span>` : ""}</label>`;
  }

  _zoneCard(zone, data) {
    const t = this._t;
    const status = zone.status;
    const thermostats = zone.thermostats.map((id) => data.thermostats[id]).filter(Boolean);
    const needsResume = thermostats.some((s) => s.hold === "manual" || s.hold === "kept");
    const next = status.next_change
      ? `<span>${esc(this._fmt("next", { time: this._time(status.next_change), preset: this._presetLabel(status.next_preset) }))}</span>`
      : "";
    return `
      <section class="card zone ${zone.enabled ? "" : "disabled"}">
        <div class="zone-head">
          <ha-icon class="zone-icon" icon="${esc(zone.icon)}"></ha-icon>
          <div class="zone-title">
            <h2>${esc(zone.name)}</h2>
            <div class="sub"><span class="badge p-${esc(status.desired)}">${esc(this._presetLabel(status.desired))}</span>${next}</div>
          </div>
          <div class="zone-actions">
            ${needsResume ? `<button class="text" data-action="resume-zone" data-zone="${esc(zone.id)}"><ha-icon icon="mdi:calendar-sync"></ha-icon>${esc(t.resume)}</button>` : ""}
            ${this._isAdmin ? `<button class="icon" title="${esc(t.edit_zone)}" aria-label="${esc(t.edit_zone)}" data-action="edit-zone" data-zone="${esc(zone.id)}"><ha-icon icon="mdi:pencil"></ha-icon></button>` : ""}
            ${this._toggle("zone-enabled", zone.enabled, "", `data-zone="${esc(zone.id)}" aria-label="${esc(zone.name)}"`)}
          </div>
        </div>
        ${this._week(zone.week, { zone, boost: zone.boost && data.boost.enabled ? data.boost.week : null })}
        <div class="thermostats">
          ${thermostats.length ? thermostats.map((s) => this._thermostat(s)).join("") : `<div class="muted">${esc(t.no_thermostats)}</div>`}
        </div>
      </section>`;
  }

  _boostCard(data) {
    const t = this._t;
    const week = Object.fromEntries(DAYS.map((d) => [d, intervalsToBlocks(data.boost.week[d] || [])]));
    return `
      <section class="card zone ${data.boost.enabled ? "" : "disabled"}">
        <div class="zone-head">
          <ha-icon class="zone-icon" icon="mdi:rocket-launch"></ha-icon>
          <div class="zone-title"><h2>${esc(t.boost_window)}</h2><div class="sub">${esc(t.boost_hint)}</div></div>
        </div>
        ${this._week(week, { boostEditor: true })}
      </section>`;
  }

  _week(week, { zone = null, boost = null, boostEditor = false } = {}) {
    const t = this._t;
    const now = this._now();
    const editable = this._isAdmin;
    return `
      <div class="week" ${editable ? `title="${esc(t.day_hint)}"` : ""}>
        <div class="week-row ticks"><span></span><div class="scale">
          ${TICKS.map((h) => `<span style="left:${(h / 24) * 100}%">${h}</span>`).join("")}
        </div></div>
        ${DAYS.map((day, index) => `
          <div class="week-row">
            <span class="day ${index === now.day ? "today" : ""}">${esc(t.days[index])}</span>
            <button class="bar" ${editable ? "" : "disabled"} data-action="edit-day" data-day="${day}"
              ${zone ? `data-zone="${esc(zone.id)}"` : ""} ${boostEditor ? 'data-boost="1"' : ""}
              aria-label="${esc(t.days_long[index])}">
              ${this._segments(week[day])}
              ${boost ? (boost[day] || []).map((i) => `<span class="boost-overlay" style="left:${(i.start / DAY_MIN) * 100}%;width:${((i.end - i.start) / DAY_MIN) * 100}%"></span>`).join("") : ""}
              ${index === now.day ? `<span class="now" style="left:${(now.minute / DAY_MIN) * 100}%"></span>` : ""}
            </button>
          </div>`).join("")}
      </div>`;
  }

  _segments(blocks, { selected = -1, labels = false } = {}) {
    return blocks.map((block, i) => {
      const end = i + 1 < blocks.length ? blocks[i + 1].start : DAY_MIN;
      const width = ((end - block.start) / DAY_MIN) * 100;
      const name = this._presetLabel(block.preset);
      const label = labels && width > 7 ? `<span class="seg-label">${esc(name)}<small>${hhmm(block.start)}–${hhmm(end)}</small></span>` : "";
      return `<span class="seg p-${block.preset} ${i === selected ? "selected" : ""}" data-seg="${i}"
        style="left:${(block.start / DAY_MIN) * 100}%;width:${width}%" title="${esc(name)} ${hhmm(block.start)}–${hhmm(end)}">${label}</span>`;
    }).join("");
  }

  _thermostat(status) {
    const t = this._t;
    const state = this._hass.states[status.entity_id];
    const temp = state?.attributes?.current_temperature;
    const target = state?.attributes?.temperature;
    let note = "";
    if (!status.available) note = t.unavailable;
    else if (status.hold === "manual") note = status.until ? this._fmt("manual_until", { time: this._time(status.until) }) : t.preset.none;
    else if (status.hold === "kept") note = t.kept;
    if (status.would_set) note = [note, this._fmt("would_set", { preset: this._presetLabel(status.would_set) })].filter(Boolean).join(" · ");
    const canResume = status.hold === "manual" || status.hold === "kept";
    return `
      <div class="thermostat ${status.available ? "" : "unavailable"}">
        <button class="name" data-action="more-info" data-entity="${esc(status.entity_id)}">${esc(this._thermostatName(status.entity_id))}</button>
        <span class="temp">${temp != null ? `${esc(temp)}°` : ""}${target != null ? ` <small>→ ${esc(target)}°</small>` : ""}</span>
        <span class="badge p-${esc(status.preset)}">${esc(this._presetLabel(status.preset))}</span>
        ${canResume ? `<button class="icon small" title="${esc(t.resume)}" aria-label="${esc(t.resume)}" data-action="resume-entity" data-entity="${esc(status.entity_id)}"><ha-icon icon="mdi:calendar-sync"></ha-icon></button>` : ""}
        ${note ? `<span class="note">${esc(note)}</span>` : ""}
      </div>`;
  }

  // ---------------------------------------------------------------- dialogs

  _openDialog(dialog) {
    this._dialog = dialog;
    this._renderDialog();
  }

  _closeDialog() {
    this._dialog = null;
    this._renderDialog();
  }

  _renderDialog() {
    const root = this.shadowRoot.getElementById("dialog");
    const d = this._dialog;
    if (!d) {
      root.innerHTML = "";
      return;
    }
    const focused = this.shadowRoot.activeElement;
    const focusKey = focused?.dataset?.focus;
    const body = {
      day: () => this._dayDialog(d),
      zone: () => this._zoneDialog(d),
      settings: () => this._settingsDialog(d),
      import: () => this._importDialog(d),
    }[d.kind]();
    root.innerHTML = `
      <div class="overlay" data-action="overlay">
        <div class="dialog" role="dialog" aria-modal="true" aria-labelledby="dialog-title">${body}</div>
      </div>`;
    const again = focusKey ? root.querySelector(`[data-focus="${focusKey}"]`) : null;
    if (again) {
      again.focus();
      if (typeof focused.selectionStart === "number") {
        try { again.setSelectionRange(focused.selectionStart, focused.selectionEnd); } catch (_) { /* no text selection */ }
      }
    } else if (!d.focused) {
      d.focused = true;
      root.querySelector("[data-autofocus]")?.focus();
    }
  }

  _dialogFrame(title, content, footer) {
    return `
      <header><h2 id="dialog-title">${esc(title)}</h2>
        <button class="icon" data-action="close" aria-label="${esc(this._t.close)}"><ha-icon icon="mdi:close"></ha-icon></button></header>
      <div class="dialog-body">${content}</div>
      <footer>${footer}</footer>`;
  }

  // Day editor -----------------------------------------------------------

  _openDayEditor(dayKey, zoneId, isBoost, selected = 0) {
    const data = this._data;
    const index = DAYS.indexOf(dayKey);
    let blocks;
    let title;
    if (isBoost) {
      blocks = intervalsToBlocks(data.boost.week[dayKey] || []);
      title = `${this._t.boost_window} · ${this._t.days_long[index]}`;
    } else {
      const zone = data.zones.find((z) => z.id === zoneId);
      blocks = clone(zone.week[dayKey]);
      title = `${zone.name} · ${this._t.days_long[index]}`;
    }
    this._openDialog({ kind: "day", day: dayKey, zoneId, isBoost, blocks, selected: Math.min(selected, blocks.length - 1), copyTo: [], title });
  }

  _dayDialog(d) {
    const t = this._t;
    const choices = d.isBoost ? ["off", "boost"] : PRESETS;
    const sel = d.blocks[d.selected] ? d.selected : 0;
    const block = d.blocks[sel];
    const end = sel + 1 < d.blocks.length ? d.blocks[sel + 1].start : DAY_MIN;
    const handles = d.blocks.slice(1).map((b, i) => `
      <span class="handle ${d.handle === i + 1 ? "active" : ""}" role="slider" tabindex="0" data-handle="${i + 1}" data-focus="handle-${i + 1}"
        aria-label="${esc(t.start)} ${esc(this._presetLabel(b.preset))}" aria-valuemin="0" aria-valuemax="1440"
        aria-valuenow="${b.start}" aria-valuetext="${hhmm(b.start)}"
        style="left:${(b.start / DAY_MIN) * 100}%"><span class="handle-time">${hhmm(b.start)}</span></span>`).join("");
    const content = `
      <p class="muted">${esc(t.editor_hint)}</p>
      <div class="editor-scale">${TICKS.map((h) => `<span style="left:${(h / 24) * 100}%">${h}</span>`).join("")}</div>
      <div class="editor-bar" data-editor-bar>${this._segments(d.blocks, { selected: sel, labels: true })}${handles}</div>
      <div class="block-form">
        <label>${esc(t.start)}
          <input type="time" step="900" data-action="block-start" data-focus="block-start" value="${hhmm(block.start)}" ${sel === 0 ? "disabled" : ""}></label>
        <label>${esc(t.end)}<input type="time" value="${hhmm(end === DAY_MIN ? 0 : end)}" disabled></label>
        <div class="preset-choice" role="radiogroup">
          ${choices.map((p) => `<button role="radio" aria-checked="${block.preset === p}" class="choice p-${p} ${block.preset === p ? "on" : ""}" data-action="block-preset" data-preset="${p}">${esc(this._presetLabel(p))}</button>`).join("")}
        </div>
        <div class="block-buttons">
          <button class="text" data-action="block-split" ${end - block.start < 2 * SLOT ? "disabled" : ""}><ha-icon icon="mdi:call-split"></ha-icon>${esc(t.split)}</button>
          <button class="text" data-action="block-remove" ${d.blocks.length < 2 ? "disabled" : ""}><ha-icon icon="mdi:delete-outline"></ha-icon>${esc(t.remove)}</button>
        </div>
      </div>
      <div class="copy">
        <span class="label">${esc(t.copy_to)}</span>
        <div class="day-chips">
          ${DAYS.map((day, i) => `<button class="chip-toggle ${d.copyTo.includes(day) ? "on" : ""}" aria-pressed="${d.copyTo.includes(day)}" data-action="copy-day" data-day="${day}" ${day === d.day ? "disabled" : ""}>${esc(t.days[i])}</button>`).join("")}
          <button class="text" data-action="copy-set" data-set="weekdays">${esc(t.weekdays)}</button>
          <button class="text" data-action="copy-set" data-set="weekend">${esc(t.weekend)}</button>
          <button class="text" data-action="copy-set" data-set="all">${esc(t.all)}</button>
        </div>
      </div>`;
    const footer = `
      <button class="text" data-action="close">${esc(t.cancel)}</button>
      <button class="primary" data-action="save-day" data-autofocus>${esc(t.save)}</button>`;
    return this._dialogFrame(d.title, content, footer);
  }

  _setBlocks(blocks, selectedStart) {
    const d = this._dialog;
    d.blocks = normalize(blocks);
    const index = d.blocks.findIndex((b) => b.start === selectedStart);
    d.selected = index >= 0 ? index : Math.min(d.selected, d.blocks.length - 1);
    this._renderDialog();
  }

  _splitAt(index, minute) {
    const d = this._dialog;
    const block = d.blocks[index];
    const end = index + 1 < d.blocks.length ? d.blocks[index + 1].start : DAY_MIN;
    const at = Math.max(block.start + SLOT, Math.min(end - SLOT, snap(minute ?? (block.start + end) / 2)));
    if (at <= block.start || at >= end) return;
    const other = d.isBoost ? (block.preset === "boost" ? "off" : "boost") : block.preset === "comfort" ? "eco" : "comfort";
    const blocks = clone(d.blocks);
    blocks.splice(index + 1, 0, { start: at, preset: other });
    d.blocks = normalize(blocks);
    d.selected = d.blocks.findIndex((b) => b.start === at);
    this._renderDialog();
  }

  async _saveDay() {
    const d = this._dialog;
    const days = [d.day, ...d.copyTo];
    const blocks = normalize(d.blocks);
    if (d.isBoost) {
      const boost = clone(this._data.boost);
      for (const day of days) boost.week[day] = blocksToIntervals(blocks);
      await this._call({ type: `${DOMAIN}/boost/save`, boost });
    } else {
      const zone = clone(this._data.zones.find((z) => z.id === d.zoneId));
      delete zone.status;
      for (const day of days) zone.week[day] = blocks;
      await this._call({ type: `${DOMAIN}/zone/save`, zone });
    }
    this._closeDialog();
    this._toast(this._t.saved);
  }

  // Zone editor -----------------------------------------------------------

  _openZoneEditor(zoneId) {
    const zone = zoneId ? clone(this._data.zones.find((z) => z.id === zoneId)) : null;
    this._openDialog({
      kind: "zone",
      zoneId,
      name: zone?.name || "",
      icon: zone?.icon || "mdi:home-thermometer",
      boost: zone?.boost ?? true,
      thermostats: zone?.thermostats || [],
      week: zone?.week,
      enabled: zone?.enabled ?? true,
      search: "",
    });
  }

  _zoneDialog(d) {
    const t = this._t;
    const owner = {};
    for (const zone of this._data.zones) for (const id of zone.thermostats) owner[id] = zone;
    const term = d.search.trim().toLowerCase();
    const climates = Object.keys(this._hass.states)
      .filter((id) => id.startsWith("climate."))
      .map((id) => ({ id, name: this._thermostatName(id), modes: this._hass.states[id].attributes.preset_modes || [] }))
      .filter((c) => c.modes.length)
      .filter((c) => !term || c.id.includes(term) || c.name.toLowerCase().includes(term))
      .sort((a, b) => Number(d.thermostats.includes(b.id)) - Number(d.thermostats.includes(a.id)) || a.name.localeCompare(b.name));
    const content = `
      <div class="form-grid">
        <label>${esc(t.name)}<input type="text" data-action="zone-field" data-field="name" data-focus="zone-name" value="${esc(d.name)}" data-autofocus></label>
        <label>${esc(t.icon)}
          <span class="with-icon"><ha-icon icon="${esc(d.icon)}"></ha-icon>
          <input type="text" data-action="zone-field" data-field="icon" data-focus="zone-icon" value="${esc(d.icon)}"></span></label>
      </div>
      ${this._toggle("zone-boost", d.boost, t.boost_part)}
      <h3>${esc(t.thermostats)}</h3>
      <input type="search" placeholder="${esc(t.search)}" aria-label="${esc(t.search)}" data-action="zone-search" data-focus="zone-search" value="${esc(d.search)}">
      <div class="pick-list">
        ${climates.map((c) => {
          const other = owner[c.id] && owner[c.id].id !== d.zoneId ? owner[c.id] : null;
          return `<label class="pick ${other ? "taken" : ""}">
            <input type="checkbox" data-action="zone-thermostat" data-entity="${esc(c.id)}" ${d.thermostats.includes(c.id) ? "checked" : ""} ${other ? "disabled" : ""}>
            <span>${esc(c.name)}</span><small>${esc(c.id)}${other ? ` · ${esc(this._fmt("in_zone", { zone: other.name }))}` : ""}</small></label>`;
        }).join("")}
      </div>`;
    const footer = `
      ${d.zoneId ? `<button class="text danger" data-action="delete-zone">${esc(t.delete_zone)}</button>` : ""}
      <span class="spacer"></span>
      <button class="text" data-action="close">${esc(t.cancel)}</button>
      <button class="primary" data-action="save-zone" ${d.name.trim() ? "" : "disabled"}>${esc(t.save)}</button>`;
    return this._dialogFrame(d.zoneId ? t.edit_zone : t.add_zone, content, footer);
  }

  async _saveZone() {
    const d = this._dialog;
    const zone = {
      name: d.name.trim(),
      icon: d.icon.trim() || "mdi:home-thermometer",
      boost: d.boost,
      thermostats: d.thermostats,
      enabled: d.enabled,
    };
    if (d.zoneId) zone.id = d.zoneId;
    if (d.week) zone.week = d.week;
    await this._call({ type: `${DOMAIN}/zone/save`, zone });
    this._closeDialog();
    this._toast(this._t.saved);
  }

  // Settings --------------------------------------------------------------

  _settingsDialog(d) {
    const t = this._t;
    const persons = Object.keys(this._hass.states).filter((id) => id.startsWith("person."));
    const content = `
      <h3>${esc(t.persons)}</h3>
      <p class="muted">${esc(t.persons_hint)}</p>
      <div class="pick-list short">
        ${persons.map((id) => `<label class="pick">
          <input type="checkbox" data-action="settings-person" data-entity="${esc(id)}" ${d.persons.includes(id) ? "checked" : ""}>
          <span>${esc(this._hass.states[id].attributes.friendly_name || id)}</span><small>${esc(this._hass.formatEntityState?.(this._hass.states[id]) ?? this._hass.states[id].state)}</small></label>`).join("")}
      </div>
      <div class="form-grid">
        <label>${esc(t.manual_minutes)}<input type="number" min="5" max="1440" step="5" data-action="settings-field" data-field="manual_minutes" data-focus="s1" value="${esc(d.manual_minutes)}"></label>
        <label>${esc(t.away_preset)}
          <select data-action="settings-field" data-field="away_preset">
            ${["eco", "frost"].map((p) => `<option value="${p}" ${d.away_preset === p ? "selected" : ""}>${esc(this._presetLabel(p))}</option>`).join("")}
          </select></label>
        <label>${esc(t.away_delay)}<input type="number" min="0" max="1440" data-action="settings-field" data-field="away_delay_minutes" data-focus="s2" value="${esc(d.away_delay_minutes)}"></label>
        <label>${esc(t.start_delay)}<input type="number" min="0" max="3600" step="10" data-action="settings-field" data-field="start_delay_seconds" data-focus="s3" value="${esc(d.start_delay_seconds)}"></label>
      </div>`;
    const footer = `
      <button class="text" data-action="close">${esc(t.cancel)}</button>
      <button class="primary" data-action="save-settings" data-autofocus>${esc(t.save)}</button>`;
    return this._dialogFrame(t.settings, content, footer);
  }

  async _saveSettings() {
    const d = this._dialog;
    await this._call({
      type: `${DOMAIN}/settings/save`,
      settings: {
        persons: d.persons,
        manual_minutes: Number(d.manual_minutes),
        away_preset: d.away_preset,
        away_delay_minutes: Number(d.away_delay_minutes),
        start_delay_seconds: Number(d.start_delay_seconds),
      },
    });
    this._closeDialog();
    this._toast(this._t.saved);
  }

  // Import ----------------------------------------------------------------

  _openImport() {
    const rows = Object.keys(this._hass.states)
      .filter((id) => id.startsWith("schedule."))
      .sort()
      .map((id) => {
        const label = this._hass.states[id].attributes.friendly_name || id;
        return { schedule: id, label, name: label.replace(/^(Heizplan|Heating schedule|Heating plan)\s+/i, ""), pick: false, boost: true };
      });
    const boostSchedule = rows.find((r) => /boost/i.test(r.schedule))?.schedule || "";
    for (const row of rows) row.pick = /heiz|heat/i.test(row.schedule) && row.schedule !== boostSchedule;
    this._openDialog({ kind: "import", rows, boostSchedule });
  }

  _importDialog(d) {
    const t = this._t;
    const content = `
      <p class="muted">${esc(t.import_intro)}</p>
      <div class="import-list">
        ${d.rows.map((row, i) => {
          const usedForBoost = row.schedule === d.boostSchedule;
          const on = row.pick && !usedForBoost;
          return `
          <div class="import-row ${on ? "" : "off"}">
            <input type="checkbox" aria-label="${esc(row.label)}" data-action="import-pick" data-row="${i}" ${on ? "checked" : ""} ${usedForBoost ? "disabled" : ""}>
            <span class="import-source">${esc(row.label)}<small>${esc(row.schedule)}</small></span>
            <label>${esc(t.zone_name)}<input type="text" data-action="import-name" data-row="${i}" data-focus="import-${i}" value="${esc(row.name)}" ${on ? "" : "disabled"}></label>
            <label class="inline"><input type="checkbox" data-action="import-boost" data-row="${i}" ${row.boost ? "checked" : ""} ${on ? "" : "disabled"}>${esc(t.preset.boost)}</label>
          </div>`;
        }).join("")}
      </div>
      <label>${esc(t.boost_from)}
        <select data-action="import-boost-schedule">
          <option value="">${esc(t.none)}</option>
          ${d.rows.map((row) => `<option value="${esc(row.schedule)}" ${row.schedule === d.boostSchedule ? "selected" : ""}>${esc(row.label)}</option>`).join("")}
        </select></label>`;
    const picked = d.rows.filter((r) => r.pick && r.schedule !== d.boostSchedule);
    const footer = `
      <button class="text" data-action="close">${esc(t.cancel)}</button>
      <button class="primary" data-action="save-import" ${picked.length || d.boostSchedule ? "" : "disabled"}>${esc(t.take_over)}</button>`;
    return this._dialogFrame(t.import, content, footer);
  }

  async _saveImport() {
    const d = this._dialog;
    const zones = d.rows
      .filter((r) => r.pick && r.schedule !== d.boostSchedule)
      .map((r) => ({ schedule: r.schedule, name: r.name.trim() || r.label, boost: r.boost }));
    const message = { type: `${DOMAIN}/import`, zones };
    if (d.boostSchedule) message.boost_schedule = d.boostSchedule;
    await this._call(message);
    this._closeDialog();
    this._toast(this._t.saved);
  }

  // ----------------------------------------------------------------- events

  async _onClick(ev) {
    const d = this._dialog;
    // Selecting a block in the day editor.
    // The bar is redrawn on every click, so a native dblclick never arrives:
    // two clicks on the same block within 400 ms split it there.
    if (d?.kind === "day" && !ev.target.closest("[data-handle]")) {
      const seg = ev.target.closest(".editor-bar [data-seg]");
      if (seg) {
        const index = Number(seg.dataset.seg);
        const last = this._lastSegClick;
        const now = Date.now();
        this._lastSegClick = { index, time: now };
        if (last && last.index === index && now - last.time < 400) {
          this._lastSegClick = null;
          const rect = seg.parentElement.getBoundingClientRect();
          this._splitAt(index, ((ev.clientX - rect.left) / rect.width) * DAY_MIN);
          return;
        }
        if (d.selected !== index) {
          d.selected = index;
          this._renderDialog();
        }
        return;
      }
    }
    const target = ev.target.closest("[data-action]");
    if (!target) return;
    const action = target.dataset.action;
    if (action === "overlay") {
      if (ev.target === target) this._closeDialog();
      return;
    }
    if (target.tagName === "INPUT" || target.tagName === "SELECT") return;
    try {
      switch (action) {
        case "presence":
          await this._call({ type: `${DOMAIN}/presence/set`, mode: target.dataset.mode });
          break;
        case "resume-zone":
          await this._call({ type: `${DOMAIN}/resume`, zone_id: target.dataset.zone });
          break;
        case "resume-entity":
          await this._call({ type: `${DOMAIN}/resume`, entity_id: target.dataset.entity });
          break;
        case "more-info":
          this.dispatchEvent(new CustomEvent("hass-more-info", { detail: { entityId: target.dataset.entity }, bubbles: true, composed: true }));
          break;
        case "edit-day": {
          const seg = ev.target.closest("[data-seg]");
          this._openDayEditor(target.dataset.day, target.dataset.zone, !!target.dataset.boost, seg ? Number(seg.dataset.seg) : 0);
          break;
        }
        case "edit-zone":
          this._openZoneEditor(target.dataset.zone);
          break;
        case "add-zone":
          this._openZoneEditor(null);
          break;
        case "settings":
          this._openDialog({ kind: "settings", ...clone(this._data.settings) });
          break;
        case "import":
          this._openImport();
          break;
        case "close":
          this._closeDialog();
          break;
        case "block-preset":
          d.blocks[d.selected].preset = target.dataset.preset;
          this._setBlocks(d.blocks, d.blocks[d.selected].start);
          break;
        case "block-split":
          this._splitAt(d.selected);
          break;
        case "block-remove": {
          // The removed block's time goes to the block before it.
          const blocks = clone(d.blocks);
          blocks.splice(d.selected, 1);
          if (blocks.length) blocks[0].start = 0;
          const keep = d.selected > 0 ? blocks[d.selected - 1].start : 0;
          this._setBlocks(blocks, keep);
          break;
        }
        case "copy-day": {
          const day = target.dataset.day;
          d.copyTo = d.copyTo.includes(day) ? d.copyTo.filter((x) => x !== day) : [...d.copyTo, day];
          this._renderDialog();
          break;
        }
        case "copy-set": {
          const wanted = { weekdays: DAYS.slice(0, 5), weekend: DAYS.slice(5), all: DAYS }[target.dataset.set].filter((x) => x !== d.day);
          const allOn = wanted.every((x) => d.copyTo.includes(x));
          d.copyTo = allOn ? d.copyTo.filter((x) => !wanted.includes(x)) : [...new Set([...d.copyTo, ...wanted])];
          this._renderDialog();
          break;
        }
        case "save-day":
          await this._saveDay();
          break;
        case "save-zone":
          await this._saveZone();
          break;
        case "delete-zone":
          if (confirm(this._fmt("confirm_delete", { name: d.name }))) {
            await this._call({ type: `${DOMAIN}/zone/delete`, zone_id: d.zoneId });
            this._closeDialog();
          }
          break;
        case "save-settings":
          await this._saveSettings();
          break;
        case "save-import":
          await this._saveImport();
          break;
        default:
          break;
      }
    } catch (_) {
      // _call already showed the error.
    }
  }

  async _onChange(ev) {
    const target = ev.target;
    const action = target.dataset?.action;
    const d = this._dialog;
    if (!action) return;
    try {
      switch (action) {
        case "boost-enabled":
          await this._call({ type: `${DOMAIN}/boost/enabled`, enabled: target.checked });
          break;
        case "active":
          await this._call({ type: `${DOMAIN}/active/set`, active: target.checked });
          break;
        case "zone-enabled":
          await this._call({ type: `${DOMAIN}/zone/enabled`, zone_id: target.dataset.zone, enabled: target.checked });
          break;
        case "block-start": {
          const minute = toMinute(target.value);
          if (minute === null || d.selected === 0) return;
          const prev = d.blocks[d.selected - 1];
          const next = d.blocks[d.selected + 1];
          const clamped = Math.max(prev.start + SLOT, Math.min((next ? next.start : DAY_MIN) - SLOT, snap(minute)));
          d.blocks[d.selected].start = clamped;
          this._setBlocks(d.blocks, clamped);
          break;
        }
        case "zone-boost":
          d.boost = target.checked;
          break;
        case "zone-thermostat": {
          const id = target.dataset.entity;
          d.thermostats = target.checked ? [...d.thermostats, id] : d.thermostats.filter((x) => x !== id);
          break;
        }
        case "settings-person": {
          const id = target.dataset.entity;
          d.persons = target.checked ? [...d.persons, id] : d.persons.filter((x) => x !== id);
          break;
        }
        case "settings-field":
          d[target.dataset.field] = target.value;
          break;
        case "import-pick":
          d.rows[Number(target.dataset.row)].pick = target.checked;
          this._renderDialog();
          break;
        case "import-boost":
          d.rows[Number(target.dataset.row)].boost = target.checked;
          break;
        case "import-boost-schedule":
          d.boostSchedule = target.value;
          this._renderDialog();
          break;
        default:
          break;
      }
    } catch (_) {
      // Put the control back; the server state is the truth.
      this._renderMain();
    }
  }

  _onInput(ev) {
    const target = ev.target;
    const d = this._dialog;
    if (!d) return;
    switch (target.dataset?.action) {
      case "zone-field":
        d[target.dataset.field] = target.value;
        if (target.dataset.field === "icon") target.parentElement.querySelector("ha-icon")?.setAttribute("icon", target.value);
        if (target.dataset.field === "name") {
          const save = this.shadowRoot.querySelector('[data-action="save-zone"]');
          if (save) save.disabled = !target.value.trim();
        }
        break;
      case "zone-search":
        d.search = target.value;
        this._renderDialog();
        break;
      case "import-name":
        d.rows[Number(target.dataset.row)].name = target.value;
        break;
      default:
        break;
    }
  }

  _clampHandle(index, minute) {
    const d = this._dialog;
    const prev = d.blocks[index - 1];
    const next = d.blocks[index + 1];
    return Math.max(prev.start + SLOT, Math.min((next ? next.start : DAY_MIN) - SLOT, minute));
  }

  _onPointerDown(ev) {
    const handle = ev.target.closest("[data-handle]");
    const d = this._dialog;
    if (!handle || d?.kind !== "day") return;
    ev.preventDefault();
    const index = Number(handle.dataset.handle);
    const rect = this.shadowRoot.querySelector("[data-editor-bar]").getBoundingClientRect();
    d.handle = index;
    d.selected = index;
    const move = (e) => {
      const minute = this._clampHandle(index, snap(((e.clientX - rect.left) / rect.width) * DAY_MIN));
      if (minute !== d.blocks[index].start) {
        d.blocks[index].start = minute;
        this._renderDialog();
      }
    };
    const up = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
      d.handle = null;
      this._setBlocks(d.blocks, d.blocks[index].start);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
    this._renderDialog();
  }

  _onKeyDown(ev) {
    if (ev.key === "Escape" && this._dialog) {
      this._closeDialog();
      return;
    }
    const handle = ev.target.closest?.("[data-handle]");
    const d = this._dialog;
    if (!handle || !d) return;
    const step = { ArrowLeft: -SLOT, ArrowDown: -SLOT, ArrowRight: SLOT, ArrowUp: SLOT, PageDown: -60, PageUp: 60 }[ev.key];
    if (!step) return;
    ev.preventDefault();
    const index = Number(handle.dataset.handle);
    d.blocks[index].start = this._clampHandle(index, d.blocks[index].start + step);
    d.selected = index;
    this._renderDialog();
  }
}

const STYLE = `
  :host {
    display: block;
    min-height: 100vh;
    background: var(--primary-background-color);
    color: var(--primary-text-color);
    font-family: var(--ha-font-family-body, Roboto, sans-serif);
    --ps-frost: var(--preset-schedule-frost-color, #7cb4e3);
    --ps-eco: var(--preset-schedule-eco-color, #7cc47f);
    --ps-comfort: var(--preset-schedule-comfort-color, #f6ad55);
    --ps-boost: var(--preset-schedule-boost-color, #ef6b6b);
    --ps-off: var(--secondary-background-color, #e8e8e8);
    --ps-on-color: #1d1d1d;
    --ps-radius: var(--ha-card-border-radius, 12px);
  }
  * { box-sizing: border-box; }
  .toolbar {
    display: flex; align-items: center; gap: 4px; height: var(--header-height, 56px); padding: 0 12px;
    background: var(--app-header-background-color, var(--primary-color)); color: var(--app-header-text-color, white);
    position: sticky; top: 0; z-index: 2;
  }
  .toolbar .title { font-size: 20px; margin-left: 4px; }
  :host(:not([narrow])) ha-menu-button { display: none; }
  .content { max-width: 1100px; margin: 0 auto; padding: 16px; display: flex; flex-direction: column; gap: 16px; }
  .card {
    background: var(--ha-card-background, var(--card-background-color, white));
    border-radius: var(--ps-radius); box-shadow: var(--ha-card-box-shadow, none);
    border: 1px solid var(--divider-color, rgba(0,0,0,.12)); padding: 16px;
  }
  .card.empty { color: var(--secondary-text-color); text-align: center; padding: 32px 16px; }
  .banner {
    border-radius: var(--ps-radius); padding: 12px 16px;
    background: color-mix(in srgb, var(--warning-color, #ffa600) 16%, transparent);
    border: 1px solid color-mix(in srgb, var(--warning-color, #ffa600) 45%, transparent);
  }
  .banner.error { background: color-mix(in srgb, var(--error-color, #db4437) 14%, transparent); border-color: var(--error-color, #db4437); }
  .loading { height: 200px; }
  .row { display: flex; align-items: center; gap: 16px; justify-content: space-between; }
  .row.wrap { flex-wrap: wrap; }
  .row.actions { justify-content: flex-start; flex-wrap: wrap; gap: 4px; margin-top: 12px; padding-top: 8px; border-top: 1px solid var(--divider-color); }
  .group { display: flex; align-items: center; gap: 12px; flex-wrap: wrap; }
  .label { font-size: 14px; color: var(--secondary-text-color); }
  .muted { color: var(--secondary-text-color); font-size: 14px; margin: 0 0 12px; }
  button { font: inherit; color: inherit; cursor: pointer; }
  button:disabled { cursor: default; opacity: .45; }
  button:focus-visible, input:focus-visible, select:focus-visible, .handle:focus-visible {
    outline: 2px solid var(--primary-color); outline-offset: 2px;
  }
  button.text {
    display: inline-flex; align-items: center; gap: 6px; border: 0; background: none; color: var(--primary-color);
    padding: 8px 10px; border-radius: 8px; font-weight: 500; font-size: 14px; min-height: 40px;
  }
  button.text:hover:not(:disabled) { background: color-mix(in srgb, var(--primary-color) 10%, transparent); }
  button.text.danger { color: var(--error-color, #db4437); }
  button.text ha-icon { --mdc-icon-size: 20px; }
  button.icon {
    display: inline-flex; align-items: center; justify-content: center; border: 0; background: none;
    width: 40px; height: 40px; border-radius: 50%; color: var(--secondary-text-color); flex: none;
  }
  button.icon:hover { background: color-mix(in srgb, var(--primary-text-color) 8%, transparent); }
  button.icon.small { width: 32px; height: 32px; --mdc-icon-size: 18px; }
  button.primary {
    border: 0; background: var(--primary-color); color: var(--text-primary-color, white);
    padding: 0 20px; height: 40px; border-radius: 20px; font-weight: 500;
  }
  .segmented { display: inline-flex; border: 1px solid var(--divider-color); border-radius: 20px; overflow: hidden; }
  .segmented button { border: 0; background: none; padding: 0 14px; height: 36px; font-size: 14px; }
  .segmented button + button { border-left: 1px solid var(--divider-color); }
  .segmented button.on { background: color-mix(in srgb, var(--primary-color) 18%, transparent); color: var(--primary-color); font-weight: 500; }
  .chip { display: inline-flex; align-items: center; gap: 6px; font-size: 13px; padding: 4px 10px; border-radius: 16px; background: var(--secondary-background-color); --mdc-icon-size: 16px; }
  .chip.away { background: color-mix(in srgb, var(--ps-eco) 30%, transparent); }
  .toggle { display: inline-flex; flex-direction: row; align-items: center; gap: 10px; cursor: pointer; font-size: 14px; min-height: 40px; color: var(--primary-text-color); position: relative; }
  .toggle input { position: absolute; opacity: 0; width: 1px; height: 1px; }
  .toggle .track { width: 36px; height: 20px; border-radius: 10px; background: var(--disabled-color, #bdbdbd); position: relative; transition: background .15s; flex: none; }
  .toggle .thumb { position: absolute; top: 2px; left: 2px; width: 16px; height: 16px; border-radius: 50%; background: white; transition: transform .15s; box-shadow: 0 1px 2px rgba(0,0,0,.3); }
  .toggle input:checked + .track { background: var(--primary-color); }
  .toggle input:checked + .track .thumb { transform: translateX(16px); }
  .toggle input:focus-visible + .track { outline: 2px solid var(--primary-color); outline-offset: 2px; }
  .legend { display: flex; flex-wrap: wrap; gap: 16px; font-size: 13px; color: var(--secondary-text-color); padding: 0 4px; }
  .legend span { display: inline-flex; align-items: center; gap: 6px; }
  .swatch { display: inline-block; width: 14px; height: 14px; border-radius: 4px; }
  .p-frost { background: var(--ps-frost); color: var(--ps-on-color); }
  .p-eco { background: var(--ps-eco); color: var(--ps-on-color); }
  .p-comfort { background: var(--ps-comfort); color: var(--ps-on-color); }
  .p-boost { background: var(--ps-boost); color: var(--ps-on-color); }
  .p-off { background: var(--ps-off); color: var(--secondary-text-color); }
  .p-none, .p-null, .p-undefined { background: var(--disabled-color, #bdbdbd); color: var(--ps-on-color); }
  .boost-stripe, .boost-overlay { background: repeating-linear-gradient(135deg, var(--ps-boost) 0 4px, transparent 4px 8px); }
  .zone.disabled .week, .zone.disabled .thermostats { opacity: .5; }
  .zone-head { display: flex; align-items: center; gap: 12px; margin-bottom: 12px; }
  .zone-icon { color: var(--state-icon-color, var(--secondary-text-color)); --mdc-icon-size: 28px; flex: none; }
  .zone-title { flex: 1; min-width: 0; }
  .zone-title h2 { margin: 0; font-size: 18px; font-weight: 500; }
  .sub { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; margin-top: 4px; font-size: 13px; color: var(--secondary-text-color); }
  .zone-actions { display: flex; align-items: center; gap: 4px; flex-wrap: wrap; justify-content: flex-end; }
  .badge { display: inline-block; padding: 2px 8px; border-radius: 10px; font-size: 12px; font-weight: 500; white-space: nowrap; }
  .week { display: flex; flex-direction: column; gap: 4px; }
  .week-row { display: grid; grid-template-columns: 32px 1fr; align-items: center; gap: 8px; }
  .day { font-size: 12px; color: var(--secondary-text-color); text-align: right; }
  .day.today { color: var(--primary-color); font-weight: 600; }
  .scale, .editor-scale { position: relative; height: 14px; font-size: 11px; color: var(--secondary-text-color); }
  .scale span, .editor-scale span { position: absolute; transform: translateX(-50%); }
  .scale span:first-child, .editor-scale span:first-child { transform: none; }
  .scale span:last-child, .editor-scale span:last-child { transform: translateX(-100%); }
  .bar {
    position: relative; height: 22px; border: 0; padding: 0; border-radius: 6px; overflow: hidden;
    background: var(--secondary-background-color); display: block; width: 100%;
  }
  .bar:not(:disabled):hover { box-shadow: 0 0 0 2px color-mix(in srgb, var(--primary-color) 50%, transparent); }
  .bar:disabled { opacity: 1; cursor: default; }
  .seg { position: absolute; top: 0; bottom: 0; border-right: 1px solid color-mix(in srgb, var(--card-background-color, white) 70%, transparent); }
  .boost-overlay { position: absolute; top: 0; height: 7px; pointer-events: none; }
  .now { position: absolute; top: 0; bottom: 0; width: 2px; background: var(--primary-text-color); pointer-events: none; }
  .thermostats { display: grid; grid-template-columns: repeat(auto-fill, minmax(260px, 1fr)); gap: 8px; margin-top: 14px; }
  .thermostat {
    display: flex; flex-wrap: wrap; align-items: center; gap: 4px 10px; padding: 8px 10px; min-height: 48px;
    border-radius: 10px; background: var(--secondary-background-color);
  }
  .thermostat.unavailable { opacity: .6; }
  .thermostat .name { border: 0; background: none; padding: 0; font-weight: 500; text-align: left; flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .thermostat .temp { font-size: 13px; font-variant-numeric: tabular-nums; }
  .thermostat .temp small { color: var(--secondary-text-color); }
  .thermostat .note { flex-basis: 100%; font-size: 12px; color: var(--secondary-text-color); }
  .overlay {
    position: fixed; inset: 0; background: rgba(0,0,0,.45); z-index: 10;
    display: flex; align-items: center; justify-content: center; padding: 16px;
  }
  .dialog {
    background: var(--ha-card-background, var(--card-background-color, white)); color: var(--primary-text-color);
    border-radius: 16px; width: min(760px, 100%); max-height: calc(100vh - 32px); display: flex; flex-direction: column;
    box-shadow: 0 10px 40px rgba(0,0,0,.35);
  }
  .dialog header { display: flex; align-items: center; justify-content: space-between; padding: 12px 12px 0 24px; }
  .dialog header h2 { font-size: 20px; font-weight: 500; margin: 0; }
  .dialog h3 { font-size: 15px; font-weight: 500; margin: 16px 0 8px; }
  .dialog-body { padding: 8px 24px 16px; overflow: auto; }
  .dialog footer { display: flex; align-items: center; justify-content: flex-end; gap: 8px; padding: 12px 16px 16px; border-top: 1px solid var(--divider-color); }
  .spacer { flex: 1; }
  .editor-bar { position: relative; height: 64px; border-radius: 10px; background: var(--secondary-background-color); margin: 4px 0 30px; touch-action: none; user-select: none; }
  .editor-bar .seg { cursor: pointer; display: flex; align-items: center; justify-content: center; overflow: hidden; }
  .editor-bar .seg:first-child { border-radius: 10px 0 0 10px; }
  .editor-bar .seg.selected { box-shadow: inset 0 0 0 3px var(--primary-text-color); z-index: 1; }
  .seg-label { display: flex; flex-direction: column; align-items: center; font-size: 13px; font-weight: 500; line-height: 1.2; pointer-events: none; }
  .seg-label small { font-weight: 400; font-size: 11px; }
  .handle {
    position: absolute; top: -6px; bottom: -6px; width: 24px; margin-left: -12px; z-index: 2; cursor: ew-resize;
    display: flex; justify-content: center; touch-action: none;
  }
  .handle::before { content: ""; width: 4px; border-radius: 2px; background: var(--primary-text-color); }
  .handle.active::before, .handle:hover::before, .handle:focus-visible::before { background: var(--primary-color); width: 6px; }
  .handle-time {
    position: absolute; bottom: -22px; font-size: 11px; white-space: nowrap; background: var(--card-background-color, white);
    padding: 0 3px; border-radius: 4px; font-variant-numeric: tabular-nums;
  }
  .block-form { display: flex; flex-wrap: wrap; align-items: flex-end; gap: 12px 16px; }
  .preset-choice { display: flex; flex-wrap: wrap; gap: 6px; }
  .choice { border: 2px solid transparent; border-radius: 18px; padding: 0 14px; height: 36px; font-weight: 500; }
  .choice.on { border-color: var(--primary-text-color); }
  .block-buttons { display: flex; gap: 4px; }
  .copy { margin-top: 16px; }
  .day-chips { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; margin-top: 8px; }
  .chip-toggle { border: 1px solid var(--divider-color); background: none; border-radius: 16px; height: 32px; min-width: 44px; padding: 0 10px; font-size: 13px; }
  .chip-toggle.on { background: var(--primary-color); color: var(--text-primary-color, white); border-color: var(--primary-color); }
  label { display: flex; flex-direction: column; gap: 4px; font-size: 13px; color: var(--secondary-text-color); }
  label.inline { flex-direction: row; align-items: center; gap: 6px; }
  input[type=text], input[type=search], input[type=number], input[type=time], select {
    font: inherit; font-size: 15px; color: var(--primary-text-color); background: var(--input-fill-color, var(--secondary-background-color));
    border: 1px solid var(--divider-color); border-radius: 8px; padding: 8px 10px; min-height: 40px;
  }
  input[type=search] { width: 100%; }
  input:disabled, select:disabled { opacity: .5; }
  input[type=checkbox] { width: 18px; height: 18px; accent-color: var(--primary-color); }
  .form-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 12px 16px; margin: 8px 0 12px; }
  .with-icon { display: flex; align-items: center; gap: 8px; }
  .with-icon input { flex: 1; }
  .pick-list { display: flex; flex-direction: column; height: 320px; overflow: auto; margin-top: 8px; border: 1px solid var(--divider-color); border-radius: 10px; }
  .pick-list.short { height: auto; max-height: 220px; margin-bottom: 12px; }
  .pick { display: grid; grid-template-columns: 24px 1fr; column-gap: 10px; padding: 8px 12px; color: var(--primary-text-color); font-size: 14px; cursor: pointer; }
  .pick + .pick { border-top: 1px solid var(--divider-color); }
  .pick input { grid-row: span 2; align-self: center; }
  .pick small { color: var(--secondary-text-color); font-size: 12px; }
  .pick.taken { opacity: .55; cursor: default; }
  .import-list { display: flex; flex-direction: column; gap: 8px; margin-bottom: 16px; }
  .import-row { display: grid; grid-template-columns: 24px minmax(140px, 1fr) minmax(160px, 1fr) auto; align-items: center; gap: 12px; padding: 8px 12px; border-radius: 10px; background: var(--secondary-background-color); }
  .import-row.off .import-source { opacity: .6; }
  .import-source { display: flex; flex-direction: column; font-size: 14px; }
  .import-source small { color: var(--secondary-text-color); font-size: 12px; }
  @media (max-width: 600px) {
    .content { padding: 8px; gap: 12px; }
    .card { padding: 12px; }
    .week-row { grid-template-columns: 24px 1fr; gap: 6px; }
    .zone-head { flex-wrap: wrap; }
    .overlay { padding: 0; align-items: stretch; }
    .dialog { border-radius: 0; max-height: 100vh; height: 100%; width: 100%; }
    .dialog-body { padding: 8px 16px 16px; }
    .import-row { grid-template-columns: 24px 1fr; }
    .import-row label { grid-column: 2; }
    .seg-label small { display: none; }
  }
  @media (prefers-reduced-motion: reduce) { .toggle .track, .toggle .thumb { transition: none; } }
`;

// A newer script loaded into an open page (after an update) cannot redefine
// the element; the page picks up the new version on its next reload.
if (!customElements.get("preset-schedule-panel")) {
  customElements.define("preset-schedule-panel", PresetSchedulePanel);
}
