// Preset Heating Schedule – sidebar panel, built with Lit.
// Talks to the integration over its websocket API (preset_schedule/*) and
// reads live thermostat states from hass.
import { LitElement, css, html } from "lit";
import { base, themeVars, toggle } from "./styles.js";
import { translator } from "./i18n.js";
import { DAYS, DOMAIN, PRESETS, callWS, define, intervalsToBlocks, nowIn } from "./util.js";
import "./week.js";
import "./zone-card.js";
import "./day-editor.js";
import "./zone-editor.js";
import "./settings-editor.js";
import "./import-editor.js";

class PresetSchedulePanel extends LitElement {
  static properties = {
    hass: { attribute: false },
    narrow: { type: Boolean, reflect: true },
    panel: { attribute: false },
    _data: { state: true },
    _error: { state: true },
    _dialog: { state: true },
    _now: { state: true },
  };

  constructor() {
    super();
    this._data = null;
    this._error = null;
    this._dialog = null;
    this._now = null;
    this._signature = "";
  }

  connectedCallback() {
    super.connectedCallback();
    this._subscribe();
    this._clock = setInterval(() => this._tick(), 30000);
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    clearInterval(this._clock);
    this._unsubscribe();
  }

  _subscribe() {
    if (this._unsub || !this.hass || !this.isConnected) return;
    this._unsub = this.hass.connection.subscribeMessage((data) => {
      this._data = data;
      this._error = null;
    }, { type: `${DOMAIN}/subscribe` });
    this._unsub.catch((err) => {
      this._unsub = null;
      this._error = err.message || String(err);
    });
  }

  _unsubscribe() {
    if (!this._unsub) return;
    this._unsub.then((unsub) => unsub()).catch(() => {});
    this._unsub = null;
  }

  _tick() {
    const now = nowIn(this.hass?.config?.time_zone);
    if (now.day !== this._now?.day || now.minute !== this._now?.minute) this._now = now;
  }

  // hass changes many times a second; render only when something shown changed.
  shouldUpdate(changed) {
    if (!changed.has("hass") || changed.size > 1 || !this._data) return true;
    const signature = this._stateSignature();
    if (signature === this._signature) return false;
    this._signature = signature;
    return true;
  }

  _stateSignature() {
    const ids = [...Object.keys(this._data.thermostats || {}), ...(this._data.settings?.persons || [])];
    const climates = Object.keys(this.hass.states).filter((id) => id.startsWith("climate.") || id.startsWith("schedule."));
    return [
      this.hass.language,
      this.hass.user?.is_admin,
      climates.length,
      ...ids.map((id) => this.hass.states[id]?.last_updated || ""),
    ].join("|");
  }

  willUpdate(changed) {
    if (changed.has("hass")) {
      this._subscribe();
      if (!this._now) this._tick();
    }
  }

  render() {
    const { hass } = this;
    if (!hass) return "";
    const { t } = translator(hass);
    return html`
      <div class="toolbar">
        <ha-menu-button .hass=${hass} .narrow=${this.narrow}></ha-menu-button>
        <div class="title">${t.title}</div>
      </div>
      <div class="content">${this._content()}</div>
      ${this._dialogTemplate()}`;
  }

  _content() {
    const { hass, _data: data } = this;
    const { t, preset } = translator(hass);
    if (this._error && !data) return html`<div class="banner error">${this._error}</div>`;
    if (!data) return html`<div class="loading"></div>`;
    const admin = !!hass.user?.is_admin;
    const presence = data.presence;
    return html`
      ${!data.active ? html`<div class="banner">${t.dry_run}</div>` : ""}
      ${data.active && !data.ready ? html`<div class="banner">${t.not_ready}</div>` : ""}
      <section class="card">
        <div class="row">
          <div class="group">
            <span class="label">${t.presence}</span>
            <div class="segmented" role="radiogroup" aria-label=${t.presence}>
              ${["auto", "home", "away"].map((mode) => html`
                <button role="radio" aria-checked=${presence.mode === mode} class=${presence.mode === mode ? "on" : ""}
                  @click=${() => this._ws({ type: `${DOMAIN}/presence/set`, mode })}>${t[mode]}</button>`)}
            </div>
            <span class="chip ${presence.away ? "away" : "home"}">
              <ha-icon icon=${presence.away ? "mdi:home-export-outline" : "mdi:home-account"}></ha-icon>
              ${presence.away ? t.now_away : t.now_home}</span>
          </div>
          <div class="group">
            ${toggle({
              checked: data.boost.enabled,
              label: t.boost_window,
              onChange: (enabled, input) => this._ws({ type: `${DOMAIN}/boost/enabled`, enabled }, input),
            })}
            ${admin ? toggle({
              checked: data.active,
              label: t.control,
              onChange: (active, input) => this._ws({ type: `${DOMAIN}/active/set`, active }, input),
            }) : ""}
          </div>
        </div>
        ${admin ? html`
          <div class="actions">
            <button class="text" @click=${() => this._open({ kind: "zone" })}><ha-icon icon="mdi:plus"></ha-icon>${t.add_zone}</button>
            <button class="text" @click=${() => this._open({ kind: "import" })}><ha-icon icon="mdi:import"></ha-icon>${t.import}</button>
            <button class="text" @click=${() => this._open({ kind: "settings" })}><ha-icon icon="mdi:cog"></ha-icon>${t.settings}</button>
          </div>` : ""}
      </section>
      <div class="legend">
        ${PRESETS.map((p) => html`<span><i class="swatch p-${p}"></i>${preset(p)}</span>`)}
        <span><i class="swatch boost-stripe"></i>${t.boost_window}</span>
      </div>
      ${data.zones.length
        ? data.zones.map((zone) => html`
          <preset-schedule-zone-card .hass=${hass} .zone=${zone} .data=${data} .now=${this._now}
            @open-dialog=${(ev) => this._open(ev.detail)}></preset-schedule-zone-card>`)
        : html`<div class="card empty">${t.no_zones}</div>`}
      <section class="card ${data.boost.enabled ? "" : "disabled"}">
        <div class="head">
          <ha-icon class="icon-zone" icon="mdi:rocket-launch"></ha-icon>
          <div class="title-block"><h2>${t.boost_window}</h2><div class="sub">${t.boost_hint}</div></div>
        </div>
        <preset-schedule-week .hass=${hass} .now=${this._now} ?editable=${admin}
          .week=${Object.fromEntries(DAYS.map((d) => [d, intervalsToBlocks(data.boost.week[d] || [])]))}
          @edit-day=${(ev) => this._open({ kind: "day", ...ev.detail })}></preset-schedule-week>
      </section>`;
  }

  _dialogTemplate() {
    const d = this._dialog;
    if (!d || !this._data) return "";
    const close = () => { this._dialog = null; };
    switch (d.kind) {
      case "day":
        return html`<preset-schedule-day-editor .hass=${this.hass} .data=${this._data} .params=${d}
          @closed=${close}></preset-schedule-day-editor>`;
      case "zone":
        return html`<preset-schedule-zone-editor .hass=${this.hass} .data=${this._data} .params=${d}
          @closed=${close}></preset-schedule-zone-editor>`;
      case "settings":
        return html`<preset-schedule-settings-editor .hass=${this.hass} .data=${this._data}
          @closed=${close}></preset-schedule-settings-editor>`;
      case "import":
        return html`<preset-schedule-import-editor .hass=${this.hass} @closed=${close}></preset-schedule-import-editor>`;
      default:
        return "";
    }
  }

  _open(dialog) {
    // A new object each time, so the editor element is created anew.
    this._dialog = { ...dialog };
  }

  async _ws(message, input) {
    try {
      await callWS(this, this.hass, message);
    } catch (_) {
      if (input) input.checked = !input.checked;
    }
  }

  static styles = [themeVars, base, css`
    :host {
      display: block; min-height: 100vh; background: var(--primary-background-color); color: var(--primary-text-color);
      font-family: var(--ha-font-family-body, Roboto, sans-serif);
    }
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
    .card.disabled preset-schedule-week { opacity: .5; }
    .banner {
      border-radius: var(--ps-radius); padding: 12px 16px;
      background: color-mix(in srgb, var(--warning-color, #ffa600) 16%, transparent);
      border: 1px solid color-mix(in srgb, var(--warning-color, #ffa600) 45%, transparent);
    }
    .banner.error { background: color-mix(in srgb, var(--error-color, #db4437) 14%, transparent); border-color: var(--error-color, #db4437); }
    .loading { height: 200px; }
    .row { display: flex; align-items: center; gap: 16px; justify-content: space-between; flex-wrap: wrap; }
    .actions {
      display: flex; flex-wrap: wrap; gap: 4px; margin-top: 12px; padding-top: 8px; border-top: 1px solid var(--divider-color);
    }
    .group { display: flex; align-items: center; gap: 12px; flex-wrap: wrap; }
    .segmented { display: inline-flex; border: 1px solid var(--divider-color); border-radius: 20px; overflow: hidden; }
    .segmented button { border: 0; background: none; padding: 0 14px; height: 36px; font-size: 14px; }
    .segmented button + button { border-left: 1px solid var(--divider-color); }
    .segmented button.on {
      background: color-mix(in srgb, var(--primary-color) 18%, transparent); color: var(--primary-color); font-weight: 500;
    }
    .chip {
      display: inline-flex; align-items: center; gap: 6px; font-size: 13px; padding: 4px 10px; border-radius: 16px;
      background: var(--secondary-background-color); --mdc-icon-size: 16px;
    }
    .chip.away { background: color-mix(in srgb, var(--ps-eco) 30%, transparent); }
    .legend { display: flex; flex-wrap: wrap; gap: 16px; font-size: 13px; color: var(--secondary-text-color); padding: 0 4px; }
    .legend span { display: inline-flex; align-items: center; gap: 6px; }
    .swatch { display: inline-block; width: 14px; height: 14px; border-radius: 4px; }
    .head { display: flex; align-items: center; gap: 12px; margin-bottom: 12px; }
    .icon-zone { color: var(--state-icon-color, var(--secondary-text-color)); --mdc-icon-size: 28px; flex: none; }
    .title-block { flex: 1; min-width: 0; }
    h2 { margin: 0; font-size: 18px; font-weight: 500; }
    .sub { margin-top: 4px; font-size: 13px; color: var(--secondary-text-color); }
    @media (max-width: 600px) {
      .content { padding: 8px; gap: 12px; }
      .card { padding: 12px; }
    }
  `];
}

define("preset-schedule-panel", PresetSchedulePanel);
