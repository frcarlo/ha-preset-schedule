// A zone's week: one bar per day, with the boost window and a now marker.
import { LitElement, css, html } from "lit";
import { base } from "./styles.js";
import { translator } from "./i18n.js";
import { DAYS, TICKS, blockEnd, define, fire, hhmm, pct } from "./util.js";

// The coloured blocks of one day; shared with the day editor.
export const segments = (blocks, presetLabel, { selected = -1, labels = false, onPick = null, onSplit = null } = {}) =>
  blocks.map((block, i) => {
    const end = blockEnd(blocks, i);
    const name = presetLabel(block.preset);
    const wide = (end - block.start) / 14.4 > 7;
    return html`<span class="seg p-${block.preset} ${i === selected ? "selected" : ""}" data-seg=${i}
      style="left:${pct(block.start)};width:${pct(end - block.start)}" title="${name} ${hhmm(block.start)}–${hhmm(end)}"
      @click=${onPick ? () => onPick(i) : null}
      @dblclick=${onSplit ? (ev) => onSplit(i, ev) : null}>${labels && wide
        ? html`<span class="seg-label">${name}<small>${hhmm(block.start)}–${hhmm(end)}</small></span>`
        : ""}</span>`;
  });

export const scale = () => html`${TICKS.map((h) => html`<span style="left:${(h / 24) * 100}%">${h}</span>`)}`;

export const segmentStyles = css`
  .seg { position: absolute; top: 0; bottom: 0; border-right: 1px solid color-mix(in srgb, var(--card-background-color, white) 70%, transparent); }
  .scale { position: relative; height: 14px; font-size: 11px; color: var(--secondary-text-color); }
  .scale span { position: absolute; transform: translateX(-50%); }
  .scale span:first-child { transform: none; }
  .scale span:last-child { transform: translateX(-100%); }
`;

class PresetScheduleWeek extends LitElement {
  static properties = {
    hass: { attribute: false },
    week: { attribute: false },
    boost: { attribute: false },
    now: { attribute: false },
    editable: { type: Boolean },
  };

  render() {
    const { t, preset } = translator(this.hass);
    const now = this.now || { day: -1, minute: 0 };
    return html`
      <div class="week" title=${this.editable ? t.day_hint : ""}>
        <div class="row"><span></span><div class="scale">${scale()}</div></div>
        ${DAYS.map((day, index) => html`
          <div class="row">
            <span class="day ${index === now.day ? "today" : ""}">${t.days[index]}</span>
            <button class="bar" ?disabled=${!this.editable} aria-label=${t.days_long[index]}
              @click=${(ev) => this._edit(day, ev)}>
              ${segments(this.week?.[day] || [], preset)}
              ${(this.boost?.[day] || []).map((i) => html`
                <span class="boost-overlay boost-stripe" style="left:${pct(i.start)};width:${pct(i.end - i.start)}"></span>`)}
              ${index === now.day ? html`<span class="now" style="left:${pct(now.minute)}"></span>` : ""}
            </button>
          </div>`)}
      </div>`;
  }

  _edit(day, ev) {
    const seg = ev.composedPath().find((node) => node.dataset?.seg !== undefined);
    fire(this, "edit-day", { day, segment: seg ? Number(seg.dataset.seg) : 0 });
  }

  static styles = [base, segmentStyles, css`
    :host { display: block; }
    .week { display: flex; flex-direction: column; gap: 4px; }
    .row { display: grid; grid-template-columns: 32px 1fr; align-items: center; gap: 8px; }
    .day { font-size: 12px; color: var(--secondary-text-color); text-align: right; }
    .day.today { color: var(--primary-color); font-weight: 600; }
    .bar {
      position: relative; height: 22px; border: 0; padding: 0; border-radius: 6px; overflow: hidden;
      background: var(--secondary-background-color); display: block; width: 100%;
    }
    .bar:not(:disabled):hover { box-shadow: 0 0 0 2px color-mix(in srgb, var(--primary-color) 50%, transparent); }
    .bar:disabled { opacity: 1; cursor: default; }
    .boost-overlay { position: absolute; top: 0; height: 7px; pointer-events: none; }
    .now { position: absolute; top: 0; bottom: 0; width: 2px; background: var(--primary-text-color); pointer-events: none; }
    @media (max-width: 600px) { .row { grid-template-columns: 24px 1fr; gap: 6px; } }
  `];
}

define("preset-schedule-week", PresetScheduleWeek);
