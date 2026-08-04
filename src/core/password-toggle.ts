import { Bindings, assertBrowser, emit, type Behavior } from "./internal/bindings.js";

export interface PasswordToggleOptions {
  /** The field to reveal. Defaults to the element named by `aria-controls`. */
  input?: HTMLInputElement;
  /** Accessible names for the two states. */
  showLabel?: string;
  hideLabel?: string;
}

const DEFAULTS = {
  showLabel: "Show password",
  hideLabel: "Hide password",
};

/**
 * Reveals and hides a password field.
 *
 * The trigger must be a real `<button type="button">` carrying
 * `aria-controls="<input id>"`. v1 used a bare `<span>` with a click handler,
 * so the control could not be reached by keyboard at all, had no accessible
 * name, and never announced its state.
 *
 *   <input class="pg-input" id="pw" type="password" placeholder=" ">
 *   <button type="button" class="pg-btn ..." aria-controls="pw"
 *           data-pg-password-toggle>…</button>
 */
export class PasswordToggle implements Behavior {
  readonly element: HTMLButtonElement;
  readonly input: HTMLInputElement;

  #bindings = new Bindings();
  #labels: { show: string; hide: string };

  private constructor(
    element: HTMLButtonElement,
    input: HTMLInputElement,
    options: PasswordToggleOptions
  ) {
    this.element = element;
    this.input = input;
    this.#labels = {
      show: options.showLabel ?? DEFAULTS.showLabel,
      hide: options.hideLabel ?? DEFAULTS.hideLabel,
    };

    const b = this.#bindings;
    b.setAttribute(element, "aria-pressed", String(this.isRevealed));
    b.setAttribute(element, "aria-label", this.isRevealed ? this.#labels.hide : this.#labels.show);

    // Restore the field to a password on teardown, so a component unmounting
    // mid-reveal cannot leave the value exposed in a re-rendered tree.
    const originalType = input.type;
    b.add(() => {
      input.type = originalType;
    });

    b.on<HTMLButtonElement, MouseEvent>(element, "click", (event) => {
      event.preventDefault();
      this.toggle();
    });
  }

  static attach(
    element: HTMLButtonElement,
    options: PasswordToggleOptions = {}
  ): PasswordToggle {
    assertBrowser("PasswordToggle.attach");

    const controls = element.getAttribute("aria-controls");
    const input =
      options.input ??
      (controls ? document.getElementById(controls) : null);

    if (!(input instanceof HTMLInputElement)) {
      throw new TypeError(
        "Pugna: PasswordToggle needs the password <input>. Give the button " +
          'aria-controls="<input id>", or pass { input }.'
      );
    }
    return new PasswordToggle(element, input, options);
  }

  get isRevealed(): boolean {
    return this.input.type === "text";
  }

  toggle(): void {
    this.reveal(!this.isRevealed);
  }

  reveal(next: boolean): void {
    if (next === this.isRevealed) return;

    // Changing `type` resets the caret to the end in most engines, which throws
    // the user out of position mid-edit.
    const { selectionStart, selectionEnd } = this.input;
    const focused = document.activeElement === this.input;

    this.input.type = next ? "text" : "password";
    this.element.setAttribute("aria-pressed", String(next));
    this.element.setAttribute("aria-label", next ? this.#labels.hide : this.#labels.show);

    if (focused) {
      this.input.focus();
      if (selectionStart !== null && selectionEnd !== null) {
        try {
          this.input.setSelectionRange(selectionStart, selectionEnd);
        } catch {
          // Some input types reject selection APIs; position is cosmetic here.
        }
      }
    }

    emit(this.element, "pg:password-toggle:change", { revealed: next });
  }

  detach(): void {
    this.#bindings.destroy();
  }
}
