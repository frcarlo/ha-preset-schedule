// Day editor: drag the borders between blocks on a 15 minute grid, pick a
// block's preset, split or remove it, and copy the day to other days.
// The same editor serves the boost window, with the presets "off" and "boost".
import { LitElement, css, html } from "lit";
import { base, forms } from "./styles.js";
import { translator } from "./i18n.js";
import { scale, segmentStyles, segments } from "./week.js";
import {
  DAYS, DAY_MIN, DOMAIN, PRESETS, SLOT, blockEnd, blocksToIntervals, callWS, clone, define, fire, hhmm,
  intervalsToBlocks, normalize, pct, snap, toMinute, toast,
} from "./util.js";
import "./dialog.js";

class PresetScheduleDayEditor extends LitElement {
  static properties = {
    hass: { attribute: false },
    data: { attribute: false },
    params: { attribute: false },
    _blocks: { state: true },
    _selected: { state: true },
    _dragging: { state: true },
    _copyTo: { state: true },
  };

  constructor() {
    super();
    this._blocks = null;
    this._selected = 0;
    this._dragging = null;
    this._copyTo = [];
  }

  // Takes a copy of the day when it opens; later updates do not reset the edit.
  willUpdate() {
    if (this._blocks || !this.params || !this.data) return;
    const { day, zoneId, segment = 0 } = this.params;
    this._blocks = zoneId
      ? clone(this.data.zones.find((z) => z.id === zoneId).week[day])
      : intervalsToBlocks(this.data.boost.week[day] || []);
    this._selected = Math.min(segment, this._blocks.length - 1);
  }

  get _isBoost() {
    return !this.params.zoneId;
  }

  render() {
    if (!this._blocks) return "";
    const { t, preset } = translator(this.hass);
    const { day, zoneId } = this.params;
    const index = DAYS.indexOf(day);
    const owner = zoneId ? this.data.zones.find((z) => z.id === zoneId)?.name : t.boost_window;
    const blocks = this._blocks;
    const sel = blocks[this._selected] ? this._selected : 0;
    const block = blocks[sel];
    const end = blockEnd(blocks, sel);
    const choices = this._isBoost ? ["off", "boost"] : PRESETS;
    return html`
      <preset-schedule-dialog .heading=${`${owner} · ${t.days_long[index]}`} .closeLabel=${t.close}
        @closed=${() => fire(this, "closed")}>
        <p class="muted">${t.editor_hint}</p>
        <div class="scale">${scale()}</div>
        <div class="editor-bar">
          ${segments(blocks, preset, {
            selected: sel,
            labels: true,
            onPick: (i) => { this._selected = i; },
            onSplit: (i, ev) => this._splitAt(i, this._minuteAt(ev.clientX)),
          })}
          ${blocks.slice(1).map((b, i) => html`
            <span class="handle ${this._dragging === i + 1 ? "active" : ""}" role="slider" tabindex="0"
              aria-label="${t.start} ${preset(b.preset)}" aria-valuemin="0" aria-valuemax=${DAY_MIN}
              aria-valuenow=${b.start} aria-valuetext=${hhmm(b.start)} style="left:${pct(b.start)}"
              @pointerdown=${(ev) => this._drag(ev, i + 1)} @keydown=${(ev) => this._key(ev, i + 1)}>
              <span class="handle-time">${hhmm(b.start)}</span></span>`)}
        </div>
        <div class="block-form">
          <label>${t.start}
            <input type="time" step="900" .value=${hhmm(block.start)} ?disabled=${sel === 0}
              @change=${(ev) => this._setStart(sel, ev.target)}></label>
          <label>${t.end}<input type="time" .value=${hhmm(end === DAY_MIN ? 0 : end)} disabled></label>
          <div class="preset-choice" role="radiogroup">
            ${choices.map((p) => html`
              <button role="radio" aria-checked=${block.preset === p} class="choice p-${p} ${block.preset === p ? "on" : ""}"
                @click=${() => this._setPreset(sel, p)}>${preset(p)}</button>`)}
          </div>
          <div class="block-buttons">
            <button class="text" ?disabled=${end - block.start < 2 * SLOT} @click=${() => this._splitAt(sel)}>
              <ha-icon icon="mdi:call-split"></ha-icon>${t.split}</button>
            <button class="text" ?disabled=${blocks.length < 2} @click=${() => this._remove(sel)}>
              <ha-icon icon="mdi:delete-outline"></ha-icon>${t.remove}</button>
          </div>
        </div>
        <div class="copy">
          <span class="label">${t.copy_to}</span>
          <div class="day-chips">
            ${DAYS.map((d, i) => html`
              <button class="chip-toggle ${this._copyTo.includes(d) ? "on" : ""}" aria-pressed=${this._copyTo.includes(d)}
                ?disabled=${d === day} @click=${() => this._toggleCopy([d])}>${t.days[i]}</button>`)}
            <button class="text" @click=${() => this._toggleCopy(DAYS.slice(0, 5))}>${t.weekdays}</button>
            <button class="text" @click=${() => this._toggleCopy(DAYS.slice(5))}>${t.weekend}</button>
            <button class="text" @click=${() => this._toggleCopy(DAYS)}>${t.all}</button>
          </div>
        </div>
        <button slot="footer" class="text" @click=${() => fire(this, "closed")}>${t.cancel}</button>
        <button slot="footer" class="primary" autofocus @click=${this._save}>${t.save}</button>
      </preset-schedule-dialog>`;
  }

  _minuteAt(clientX) {
    const rect = this.renderRoot.querySelector(".editor-bar").getBoundingClientRect();
    return ((clientX - rect.left) / rect.width) * DAY_MIN;
  }

  // Normalizes the blocks and keeps the block that starts at `start` selected.
  _commit(blocks, start) {
    this._blocks = normalize(blocks);
    const index = this._blocks.findIndex((b) => b.start === start);
    this._selected = index >= 0 ? index : Math.min(this._selected, this._blocks.length - 1);
  }

  _clamp(index, minute) {
    const prev = this._blocks[index - 1];
    return Math.max(prev.start + SLOT, Math.min(blockEnd(this._blocks, index) - SLOT, minute));
  }

  _move(index, minute) {
    const blocks = clone(this._blocks);
    blocks[index].start = this._clamp(index, minute);
    this._blocks = blocks;
    this._selected = index;
  }

  _setStart(index, input) {
    const minute = toMinute(input.value);
    if (minute === null || index === 0) return;
    this._move(index, snap(minute));
    this._commit(this._blocks, this._blocks[index].start);
    input.value = hhmm(this._blocks[this._selected].start);
  }

  _setPreset(index, preset) {
    const blocks = clone(this._blocks);
    blocks[index].preset = preset;
    this._commit(blocks, blocks[index].start);
  }

  _splitAt(index, minute) {
    const block = this._blocks[index];
    const end = blockEnd(this._blocks, index);
    const at = Math.max(block.start + SLOT, Math.min(end - SLOT, snap(minute ?? (block.start + end) / 2)));
    if (at <= block.start || at >= end) return;
    const other = this._isBoost
      ? (block.preset === "boost" ? "off" : "boost")
      : (block.preset === "comfort" ? "eco" : "comfort");
    const blocks = clone(this._blocks);
    blocks.splice(index + 1, 0, { start: at, preset: other });
    this._commit(blocks, at);
  }

  // The removed block's time goes to the block before it.
  _remove(index) {
    const blocks = clone(this._blocks);
    blocks.splice(index, 1);
    if (blocks.length) blocks[0].start = 0;
    this._commit(blocks, index > 0 ? blocks[index - 1].start : 0);
  }

  _drag(ev, index) {
    ev.preventDefault();
    const handle = ev.currentTarget;
    handle.setPointerCapture(ev.pointerId);
    handle.focus();
    this._dragging = index;
    this._selected = index;
    const move = (e) => {
      const minute = this._clamp(index, snap(this._minuteAt(e.clientX)));
      if (minute !== this._blocks[index].start) this._move(index, minute);
    };
    const up = () => {
      handle.removeEventListener("pointermove", move);
      handle.removeEventListener("pointerup", up);
      handle.removeEventListener("pointercancel", up);
      this._dragging = null;
      this._commit(this._blocks, this._blocks[index].start);
    };
    handle.addEventListener("pointermove", move);
    handle.addEventListener("pointerup", up);
    handle.addEventListener("pointercancel", up);
  }

  _key(ev, index) {
    const step = { ArrowLeft: -SLOT, ArrowDown: -SLOT, ArrowRight: SLOT, ArrowUp: SLOT, PageDown: -60, PageUp: 60 }[ev.key];
    if (!step) return;
    ev.preventDefault();
    this._move(index, this._blocks[index].start + step);
  }

  _toggleCopy(days) {
    const wanted = days.filter((d) => d !== this.params.day);
    const allOn = wanted.every((d) => this._copyTo.includes(d));
    this._copyTo = allOn ? this._copyTo.filter((d) => !wanted.includes(d)) : [...new Set([...this._copyTo, ...wanted])];
  }

  async _save() {
    const days = [this.params.day, ...this._copyTo];
    const blocks = normalize(this._blocks);
    try {
      if (this._isBoost) {
        const boost = clone(this.data.boost);
        for (const day of days) boost.week[day] = blocksToIntervals(blocks);
        await callWS(this, this.hass, { type: `${DOMAIN}/boost/save`, boost });
      } else {
        const zone = clone(this.data.zones.find((z) => z.id === this.params.zoneId));
        delete zone.status;
        for (const day of days) zone.week[day] = blocks;
        await callWS(this, this.hass, { type: `${DOMAIN}/zone/save`, zone });
      }
    } catch (_) {
      return;
    }
    toast(this, translator(this.hass).t.saved);
    fire(this, "closed");
  }

  static styles = [base, forms, segmentStyles, css`
    .editor-bar {
      position: relative; height: 64px; border-radius: 10px; background: var(--secondary-background-color);
      margin: 4px 0 30px; touch-action: none; user-select: none;
    }
    .editor-bar .seg { cursor: pointer; display: flex; align-items: center; justify-content: center; overflow: hidden; }
    .editor-bar .seg:first-child { border-radius: 10px 0 0 10px; }
    .editor-bar .seg.selected { box-shadow: inset 0 0 0 3px var(--primary-text-color); z-index: 1; }
    .seg-label { display: flex; flex-direction: column; align-items: center; font-size: 13px; font-weight: 500; line-height: 1.2; pointer-events: none; }
    .seg-label small { font-weight: 400; font-size: 11px; }
    .handle {
      position: absolute; top: -6px; bottom: -6px; width: 24px; margin-left: -12px; z-index: 2; cursor: ew-resize;
      display: flex; justify-content: center; touch-action: none; outline: none;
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
    .chip-toggle {
      border: 1px solid var(--divider-color); background: none; border-radius: 16px; height: 32px; min-width: 44px;
      padding: 0 10px; font-size: 13px;
    }
    .chip-toggle.on { background: var(--primary-color); color: var(--text-primary-color, white); border-color: var(--primary-color); }
    @media (max-width: 600px) { .seg-label small { display: none; } }
  `];
}

define("preset-schedule-day-editor", PresetScheduleDayEditor);
