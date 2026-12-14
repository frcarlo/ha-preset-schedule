// One zone: its wanted preset, its week and its thermostats.
import { LitElement, css, html } from "lit";
import { base, toggle } from "./styles.js";
import { translator } from "./i18n.js";
import { DOMAIN, callWS, define, fire, formatTime, thermostatName } from "./util.js";
import "./week.js";

const holds = (s) => s.hold === "manual" || s.hold === "kept";

class PresetScheduleZoneCard extends LitElement {
  static properties = {
    hass: { attribute: false },
    zone: { attribute: false },
    data: { attribute: false },
    now: { attribute: false },
  };

  render() {
    const { hass, zone, data } = this;
    const { t, fmt, preset } = translator(hass);
    const admin = !!hass.user?.is_admin;
    const status = zone.status;
    const thermostats = zone.thermostats.map((id) => data.thermostats[id]).filter(Boolean);
    return html`
      <section class="card ${zone.enabled ? "" : "disabled"}">
        <div class="head">
          <ha-icon class="icon-zone" .icon=${zone.icon}></ha-icon>
          <div class="title">
            <h2>${zone.name}</h2>
            <div class="sub">
              <span class="badge p-${status.desired}">${preset(status.desired)}</span>
              ${status.next_change
                ? html`<span>${fmt("next", { time: formatTime(hass, status.next_change), preset: preset(status.next_preset) })}</span>`
                : ""}
            </div>
          </div>
          <div class="actions">
            ${thermostats.some(holds) ? html`
              <button class="text" @click=${() => this._resume({ zone_id: zone.id })}>
                <ha-icon icon="mdi:calendar-sync"></ha-icon>${t.resume}</button>` : ""}
            ${admin ? html`
              <button class="icon" title=${t.edit_zone} aria-label=${t.edit_zone}
                @click=${() => fire(this, "open-dialog", { kind: "zone", zoneId: zone.id })}>
                <ha-icon icon="mdi:pencil"></ha-icon></button>` : ""}
            ${toggle({
              checked: zone.enabled,
              ariaLabel: zone.name,
              onChange: (enabled, input) => this._ws({ type: `${DOMAIN}/zone/enabled`, zone_id: zone.id, enabled }, input),
            })}
          </div>
        </div>
        <preset-schedule-week .hass=${hass} .week=${zone.week} .now=${this.now} ?editable=${admin}
          .boost=${zone.boost && data.boost.enabled ? data.boost.week : null}
          @edit-day=${(ev) => fire(this, "open-dialog", { kind: "day", zoneId: zone.id, ...ev.detail })}>
        </preset-schedule-week>
        <div class="thermostats">
          ${thermostats.length
            ? thermostats.map((s) => this._thermostat(s))
            : html`<div class="muted">${t.no_thermostats}</div>`}
        </div>
      </section>`;
  }

  _thermostat(status) {
    const { hass } = this;
    const { t, fmt, preset } = translator(hass);
    const attrs = hass.states[status.entity_id]?.attributes || {};
    const notes = [];
    if (!status.available) notes.push(t.unavailable);
    else if (status.hold === "manual") notes.push(status.until ? fmt("manual_until", { time: formatTime(hass, status.until) }) : t.preset.none);
    else if (status.hold === "kept") notes.push(t.kept);
    if (status.would_set) notes.push(fmt("would_set", { preset: preset(status.would_set) }));
    return html`
      <div class="thermostat ${status.available ? "" : "unavailable"}">
        <button class="name" @click=${() => fire(this, "hass-more-info", { entityId: status.entity_id })}>
          ${thermostatName(hass, status.entity_id)}</button>
        <span class="temp">${attrs.current_temperature != null ? `${attrs.current_temperature}°` : ""}${attrs.temperature != null
          ? html` <small>→ ${attrs.temperature}°</small>` : ""}</span>
        <span class="badge p-${status.preset}">${preset(status.preset)}</span>
        ${holds(status) ? html`
          <button class="icon small" title=${t.resume} aria-label=${t.resume}
            @click=${() => this._resume({ entity_id: status.entity_id })}><ha-icon icon="mdi:calendar-sync"></ha-icon></button>` : ""}
        ${notes.length ? html`<span class="note">${notes.join(" · ")}</span>` : ""}
      </div>`;
  }

  _resume(target) {
    this._ws({ type: `${DOMAIN}/resume`, ...target });
  }

  async _ws(message, input) {
    try {
      await callWS(this, this.hass, message);
    } catch (_) {
      // The server state is the truth: put the switch back.
      if (input) input.checked = !input.checked;
    }
  }

  static styles = [base, css`
    :host { display: block; }
    .card {
      background: var(--ha-card-background, var(--card-background-color, white));
      border-radius: var(--ps-radius); box-shadow: var(--ha-card-box-shadow, none);
      border: 1px solid var(--divider-color, rgba(0,0,0,.12)); padding: 16px;
    }
    .disabled preset-schedule-week, .disabled .thermostats { opacity: .5; }
    .head { display: flex; align-items: center; gap: 12px; margin-bottom: 12px; }
    .icon-zone { color: var(--state-icon-color, var(--secondary-text-color)); --mdc-icon-size: 28px; flex: none; }
    .title { flex: 1; min-width: 0; }
    h2 { margin: 0; font-size: 18px; font-weight: 500; }
    .sub { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; margin-top: 4px; font-size: 13px; color: var(--secondary-text-color); }
    .actions { display: flex; align-items: center; gap: 4px; flex-wrap: wrap; justify-content: flex-end; }
    .thermostats { display: grid; grid-template-columns: repeat(auto-fill, minmax(260px, 1fr)); gap: 8px; margin-top: 14px; }
    .thermostat {
      display: flex; flex-wrap: wrap; align-items: center; gap: 4px 10px; padding: 8px 10px; min-height: 48px;
      border-radius: 10px; background: var(--secondary-background-color);
    }
    .thermostat.unavailable { opacity: .6; }
    .name {
      border: 0; background: none; padding: 0; font-weight: 500; text-align: left; flex: 1; min-width: 0;
      overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
    }
    .temp { font-size: 13px; font-variant-numeric: tabular-nums; }
    .temp small { color: var(--secondary-text-color); }
    .note { flex-basis: 100%; font-size: 12px; color: var(--secondary-text-color); }
    @media (max-width: 600px) { .card { padding: 12px; } .head { flex-wrap: wrap; } }
  `];
}

define("preset-schedule-zone-card", PresetScheduleZoneCard);
