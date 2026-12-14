// Import zones (and the boost window) from schedule helpers.
import { LitElement, css, html } from "lit";
import { base, forms } from "./styles.js";
import { translator } from "./i18n.js";
import { DOMAIN, callWS, define, fire, toast } from "./util.js";
import "./dialog.js";

class PresetScheduleImportEditor extends LitElement {
  static properties = {
    hass: { attribute: false },
    _rows: { state: true },
    _boostSchedule: { state: true },
  };

  constructor() {
    super();
    this._rows = null;
    this._boostSchedule = "";
  }

  // Guesses: a helper with "boost" in its id is the boost window, helpers
  // named like heating plans become zones.
  willUpdate() {
    if (this._rows || !this.hass) return;
    const states = this.hass.states;
    const rows = Object.keys(states).filter((id) => id.startsWith("schedule.")).sort().map((id) => {
      const label = states[id].attributes.friendly_name || id;
      return { schedule: id, label, name: label.replace(/^(Heizplan|Heating schedule|Heating plan)\s+/i, ""), pick: false, boost: true };
    });
    this._boostSchedule = rows.find((r) => /boost/i.test(r.schedule))?.schedule || "";
    for (const row of rows) row.pick = /heiz|heat/i.test(row.schedule) && row.schedule !== this._boostSchedule;
    this._rows = rows;
  }

  render() {
    if (!this._rows) return "";
    const { t } = translator(this.hass);
    const picked = this._picked();
    return html`
      <preset-schedule-dialog .heading=${t.import} .closeLabel=${t.close} @closed=${() => fire(this, "closed")}>
        <p class="muted">${t.import_intro}</p>
        <div class="import-list">
          ${this._rows.map((row, i) => {
            const usedForBoost = row.schedule === this._boostSchedule;
            const on = row.pick && !usedForBoost;
            return html`
              <div class="import-row ${on ? "" : "off"}">
                <input type="checkbox" aria-label=${row.label} .checked=${on} ?disabled=${usedForBoost}
                  @change=${(ev) => this._row(i, { pick: ev.target.checked })}>
                <span class="source">${row.label}<small>${row.schedule}</small></span>
                <label>${t.zone_name}<input type="text" .value=${row.name} ?disabled=${!on}
                  @input=${(ev) => this._row(i, { name: ev.target.value })}></label>
                <label class="inline"><input type="checkbox" .checked=${row.boost} ?disabled=${!on}
                  @change=${(ev) => this._row(i, { boost: ev.target.checked })}>${t.preset.boost}</label>
              </div>`;
          })}
        </div>
        <label>${t.boost_from}
          <select @change=${(ev) => { this._boostSchedule = ev.target.value; }}>
            <option value="" ?selected=${!this._boostSchedule}>${t.none}</option>
            ${this._rows.map((row) => html`
              <option value=${row.schedule} ?selected=${row.schedule === this._boostSchedule}>${row.label}</option>`)}
          </select></label>
        <button slot="footer" class="text" @click=${() => fire(this, "closed")}>${t.cancel}</button>
        <button slot="footer" class="primary" ?disabled=${!picked.length && !this._boostSchedule} @click=${this._save}>
          ${t.take_over}</button>
      </preset-schedule-dialog>`;
  }

  _picked() {
    return this._rows.filter((r) => r.pick && r.schedule !== this._boostSchedule);
  }

  _row(index, changes) {
    this._rows = this._rows.map((row, i) => (i === index ? { ...row, ...changes } : row));
  }

  async _save() {
    const zones = this._picked().map((r) => ({ schedule: r.schedule, name: r.name.trim() || r.label, boost: r.boost }));
    const message = { type: `${DOMAIN}/import`, zones };
    if (this._boostSchedule) message.boost_schedule = this._boostSchedule;
    try {
      await callWS(this, this.hass, message);
    } catch (_) {
      return;
    }
    toast(this, translator(this.hass).t.saved);
    fire(this, "closed");
  }

  static styles = [base, forms, css`
    .import-list { display: flex; flex-direction: column; gap: 8px; margin-bottom: 16px; }
    .import-row {
      display: grid; grid-template-columns: 24px minmax(140px, 1fr) minmax(160px, 1fr) auto; align-items: center;
      gap: 12px; padding: 8px 12px; border-radius: 10px; background: var(--secondary-background-color);
    }
    .import-row.off .source { opacity: .6; }
    .source { display: flex; flex-direction: column; font-size: 14px; }
    .source small { color: var(--secondary-text-color); font-size: 12px; }
    @media (max-width: 600px) {
      .import-row { grid-template-columns: 24px 1fr; }
      .import-row label { grid-column: 2; }
    }
  `];
}

define("preset-schedule-import-editor", PresetScheduleImportEditor);
