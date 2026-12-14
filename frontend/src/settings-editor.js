// Settings: persons for away, manual hold, away preset and delays.
import { LitElement, html } from "lit";
import { base, forms } from "./styles.js";
import { translator } from "./i18n.js";
import { DOMAIN, callWS, clone, define, fire, toast } from "./util.js";
import "./dialog.js";

class PresetScheduleSettingsEditor extends LitElement {
  static properties = {
    hass: { attribute: false },
    data: { attribute: false },
    _settings: { state: true },
  };

  constructor() {
    super();
    this._settings = null;
  }

  willUpdate() {
    if (!this._settings && this.data) this._settings = clone(this.data.settings);
  }

  render() {
    if (!this._settings) return "";
    const { hass } = this;
    const { t, preset } = translator(hass);
    const s = this._settings;
    const persons = Object.keys(hass.states).filter((id) => id.startsWith("person."));
    const number = (field, label, attrs) => html`
      <label>${label}<input type="number" min=${attrs.min} max=${attrs.max} step=${attrs.step || 1} .value=${String(s[field])}
        @change=${(ev) => this._set({ [field]: Number(ev.target.value) })}></label>`;
    return html`
      <preset-schedule-dialog .heading=${t.settings} .closeLabel=${t.close} @closed=${() => fire(this, "closed")}>
        <h3>${t.persons}</h3>
        <p class="muted">${t.persons_hint}</p>
        <div class="pick-list short">
          ${persons.map((id) => html`<label class="pick">
            <input type="checkbox" .checked=${s.persons.includes(id)} @change=${(ev) => this._person(id, ev.target.checked)}>
            <span>${hass.states[id].attributes.friendly_name || id}</span>
            <small>${hass.formatEntityState?.(hass.states[id]) ?? hass.states[id].state}</small></label>`)}
        </div>
        <div class="form-grid">
          ${number("manual_minutes", t.manual_minutes, { min: 5, max: 1440, step: 5 })}
          <label>${t.away_preset}
            <select @change=${(ev) => this._set({ away_preset: ev.target.value })}>
              ${["eco", "frost"].map((p) => html`<option value=${p} ?selected=${s.away_preset === p}>${preset(p)}</option>`)}
            </select></label>
          ${number("away_delay_minutes", t.away_delay, { min: 0, max: 1440 })}
          ${number("start_delay_seconds", t.start_delay, { min: 0, max: 3600, step: 10 })}
        </div>
        <button slot="footer" class="text" @click=${() => fire(this, "closed")}>${t.cancel}</button>
        <button slot="footer" class="primary" autofocus @click=${this._save}>${t.save}</button>
      </preset-schedule-dialog>`;
  }

  _set(changes) {
    this._settings = { ...this._settings, ...changes };
  }

  _person(id, on) {
    const list = this._settings.persons.filter((x) => x !== id);
    this._set({ persons: on ? [...list, id] : list });
  }

  async _save() {
    try {
      await callWS(this, this.hass, { type: `${DOMAIN}/settings/save`, settings: this._settings });
    } catch (_) {
      return;
    }
    toast(this, translator(this.hass).t.saved);
    fire(this, "closed");
  }

  static styles = [base, forms];
}

define("preset-schedule-settings-editor", PresetScheduleSettingsEditor);
