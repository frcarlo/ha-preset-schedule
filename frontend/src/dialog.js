// Dialog frame: overlay, title, close button, body and footer slots.
// Escape, the close button and a click on the overlay fire "closed".
import { LitElement, css, html } from "lit";
import { base } from "./styles.js";
import { define, fire } from "./util.js";

class PresetScheduleDialog extends LitElement {
  static properties = {
    heading: {},
    closeLabel: { attribute: false },
  };

  connectedCallback() {
    super.connectedCallback();
    this._onKey = (ev) => {
      if (ev.key === "Escape") {
        ev.stopPropagation();
        fire(this, "closed");
      }
    };
    this.addEventListener("keydown", this._onKey);
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    this.removeEventListener("keydown", this._onKey);
  }

  firstUpdated() {
    // Focus the element marked autofocus in the dialog's content, or the dialog.
    const content = this.querySelector("[autofocus]") || this.renderRoot.querySelector(".dialog");
    requestAnimationFrame(() => content?.focus());
  }

  render() {
    return html`
      <div class="overlay" @click=${(ev) => ev.target === ev.currentTarget && fire(this, "closed")}>
        <div class="dialog" role="dialog" aria-modal="true" aria-labelledby="title" tabindex="-1">
          <header>
            <h2 id="title">${this.heading}</h2>
            <button class="icon" aria-label=${this.closeLabel || "Close"} @click=${() => fire(this, "closed")}>
              <ha-icon icon="mdi:close"></ha-icon></button>
          </header>
          <div class="body"><slot></slot></div>
          <footer><slot name="footer"></slot></footer>
        </div>
      </div>`;
  }

  static styles = [base, css`
    .overlay {
      position: fixed; inset: 0; background: rgba(0,0,0,.45); z-index: 10;
      display: flex; align-items: center; justify-content: center; padding: 16px;
    }
    .dialog {
      background: var(--ha-card-background, var(--card-background-color, white)); color: var(--primary-text-color);
      border-radius: 16px; width: min(760px, 100%); max-height: calc(100vh - 32px); display: flex; flex-direction: column;
      box-shadow: 0 10px 40px rgba(0,0,0,.35); outline: none;
    }
    header { display: flex; align-items: center; justify-content: space-between; padding: 12px 12px 0 24px; }
    h2 { font-size: 20px; font-weight: 500; margin: 0; }
    .body { padding: 8px 24px 16px; overflow: auto; }
    footer { display: flex; align-items: center; justify-content: flex-end; gap: 8px; padding: 12px 16px 16px; border-top: 1px solid var(--divider-color); }
    @media (max-width: 600px) {
      .overlay { padding: 0; align-items: stretch; }
      .dialog { border-radius: 0; max-height: 100vh; height: 100%; width: 100%; }
      .body { padding: 8px 16px 16px; }
    }
  `];
}

define("preset-schedule-dialog", PresetScheduleDialog);
