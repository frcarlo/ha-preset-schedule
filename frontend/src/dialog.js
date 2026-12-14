// Dialog frame: title, close button, body and footer slots.
// It is a native modal <dialog>, so it sits in the browser's top layer: above
// Home Assistant's sidebar and header, and not clipped or shifted by any
// container of the panel. Escape, the close button and a click on the
// backdrop fire "closed" (not a drag that only ends on the backdrop).
import { LitElement, css, html } from "lit";
import { base } from "./styles.js";
import { define, fire } from "./util.js";

class PresetScheduleDialog extends LitElement {
  static properties = {
    heading: {},
    closeLabel: { attribute: false },
  };

  firstUpdated() {
    const dialog = this.renderRoot.querySelector("dialog");
    dialog.showModal();
    // Focus the element marked autofocus in the dialog's content.
    const wanted = this.querySelector("[autofocus]");
    if (wanted) requestAnimationFrame(() => wanted.focus());
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    this.renderRoot.querySelector("dialog")?.close();
  }

  render() {
    return html`
      <dialog aria-labelledby="title"
        @cancel=${(ev) => { ev.preventDefault(); fire(this, "closed"); }}
        @pointerdown=${(ev) => { this._downOnBackdrop = ev.target === ev.currentTarget; }}
        @click=${(ev) => this._downOnBackdrop && ev.target === ev.currentTarget && fire(this, "closed")}>
        <div class="frame">
          <header>
            <h2 id="title">${this.heading}</h2>
            <button class="icon" aria-label=${this.closeLabel || "Close"} @click=${() => fire(this, "closed")}>
              <ha-icon icon="mdi:close"></ha-icon></button>
          </header>
          <div class="body"><slot></slot></div>
          <footer><slot name="footer"></slot></footer>
        </div>
      </dialog>`;
  }

  static styles = [base, css`
    dialog {
      /* A card colour that a theme made see-through is laid over the opaque page colour. */
      --ps-dialog-color: var(--ha-dialog-surface-background, var(--mdc-theme-surface, var(--card-background-color, white)));
      background: linear-gradient(var(--ps-dialog-color), var(--ps-dialog-color)), var(--primary-background-color, white);
      color: var(--primary-text-color);
      border: 1px solid var(--divider-color, transparent); border-radius: 16px; padding: 0;
      width: min(760px, calc(100vw - 32px)); max-width: none; max-height: calc(100dvh - 32px);
      box-shadow: 0 10px 40px rgba(0,0,0,.45); overflow: hidden;
      font-family: var(--ha-font-family-body, Roboto, sans-serif);
    }
    dialog::backdrop { background: rgba(0,0,0,.6); }
    .frame { display: flex; flex-direction: column; max-height: calc(100dvh - 34px); }
    header { display: flex; align-items: center; justify-content: space-between; padding: 12px 12px 0 24px; }
    h2 { font-size: 20px; font-weight: 500; margin: 0; }
    .body { padding: 8px 24px 16px; overflow: auto; }
    footer { display: flex; align-items: center; justify-content: flex-end; gap: 8px; padding: 12px 16px 16px; border-top: 1px solid var(--divider-color); }
    @media (max-width: 600px) {
      dialog { width: 100vw; max-height: 100dvh; height: 100dvh; border-radius: 0; border: 0; }
      .frame { max-height: 100dvh; height: 100%; }
      .body { padding: 8px 16px 16px; flex: 1; }
    }
  `];
}

define("preset-schedule-dialog", PresetScheduleDialog);
