// Add or edit a zone: name, icon, boost participation and its thermostats.
import { LitElement, css, html } from "lit";
import { base, forms, toggle } from "./styles.js";
import { translator } from "./i18n.js";
import { DOMAIN, callWS, clone, define, fire, thermostatName, toast } from "./util.js";
import "./dialog.js";

class PresetScheduleZoneEditor extends LitElement {
  static properties = {
    hass: { attribute: false },
    data: { attribute: false },
    params: { attribute: false },
    _zone: { state: true },
    _search: { state: true },
  };

  constructor() {
    super();
    this._zone = null;
    this._search = "";
  }

  willUpdate() {
    if (this._zone || !this.params || !this.data) return;
    const existing = this.params.zoneId ? this.data.zones.find((z) => z.id === this.params.zoneId) : null;
    const zone = existing ? clone(existing) : {};
    delete zone.status;
    this._zone = {
      icon: "mdi:home-thermometer", boost: true, thermostats: [], enabled: true, ...zone, name: zone.name || "",
    };
  }

  render() {
    if (!this._zone) return "";
    const { hass } = this;
    const { t, fmt } = translator(hass);
    const zone = this._zone;
    const owner = {};
    for (const z of this.data.zones) for (const id of z.thermostats) owner[id] = z;
    const term = this._search.trim().toLowerCase();
    const climates = Object.keys(hass.states)
      .filter((id) => id.startsWith("climate.") && (hass.states[id].attributes.preset_modes || []).length)
      .map((id) => ({ id, name: thermostatName(hass, id) }))
      .filter((c) => !term || c.id.includes(term) || c.name.toLowerCase().includes(term))
      .sort((a, b) => Number(zone.thermostats.includes(b.id)) - Number(zone.thermostats.includes(a.id))
        || a.name.localeCompare(b.name));
    return html`
      <preset-schedule-dialog .heading=${zone.id ? t.edit_zone : t.add_zone} .closeLabel=${t.close}
        @closed=${() => fire(this, "closed")}>
        <div class="form-grid">
          <label>${t.name}<input type="text" autofocus .value=${zone.name}
            @input=${(ev) => this._set({ name: ev.target.value })}></label>
          <label>${t.icon}
            <span class="with-icon"><ha-icon .icon=${zone.icon}></ha-icon>
              <input type="text" .value=${zone.icon} @input=${(ev) => this._set({ icon: ev.target.value })}></span></label>
        </div>
        ${toggle({ checked: zone.boost, label: t.boost_part, onChange: (boost) => this._set({ boost }) })}
        <h3>${t.thermostats}</h3>
        <input type="search" placeholder=${t.search} aria-label=${t.search} .value=${this._search}
          @input=${(ev) => { this._search = ev.target.value; }}>
        <div class="pick-list">
          ${climates.map((c) => {
            const other = owner[c.id] && owner[c.id].id !== zone.id ? owner[c.id] : null;
            return html`<label class="pick ${other ? "taken" : ""}">
              <input type="checkbox" .checked=${zone.thermostats.includes(c.id)} ?disabled=${!!other}
                @change=${(ev) => this._pick(c.id, ev.target.checked)}>
              <span>${c.name}</span><small>${c.id}${other ? ` · ${fmt("in_zone", { zone: other.name })}` : ""}</small></label>`;
          })}
        </div>
        ${zone.id ? html`<button slot="footer" class="text danger" @click=${this._delete}>${t.delete_zone}</button>` : ""}
        <span slot="footer" class="spacer"></span>
        <button slot="footer" class="text" @click=${() => fire(this, "closed")}>${t.cancel}</button>
        <button slot="footer" class="primary" ?disabled=${!zone.name.trim()} @click=${this._save}>${t.save}</button>
      </preset-schedule-dialog>`;
  }

  _set(changes) {
    this._zone = { ...this._zone, ...changes };
  }

  _pick(id, on) {
    const list = this._zone.thermostats.filter((x) => x !== id);
    this._set({ thermostats: on ? [...list, id] : list });
  }

  async _save() {
    const zone = { ...this._zone, name: this._zone.name.trim(), icon: this._zone.icon.trim() || "mdi:home-thermometer" };
    try {
      await callWS(this, this.hass, { type: `${DOMAIN}/zone/save`, zone });
    } catch (_) {
      return;
    }
    toast(this, translator(this.hass).t.saved);
    fire(this, "closed");
  }

  async _delete() {
    if (!confirm(translator(this.hass).fmt("confirm_delete", { name: this._zone.name }))) return;
    try {
      await callWS(this, this.hass, { type: `${DOMAIN}/zone/delete`, zone_id: this._zone.id });
    } catch (_) {
      return;
    }
    fire(this, "closed");
  }

  static styles = [base, forms, css`
    .with-icon { display: flex; align-items: center; gap: 8px; }
    .with-icon input { flex: 1; }
  `];
}

define("preset-schedule-zone-editor", PresetScheduleZoneEditor);
