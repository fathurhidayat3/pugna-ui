import { Bindings, assertBrowser, emit, type Behavior } from "./internal/bindings.js";
import { Floating, supportsPopover } from "./internal/floating.js";
import type { Placement } from "./internal/position.js";

export interface TooltipOptions {
  placement?: Placement;
  /** Delay before showing on hover, in milliseconds. */
  delay?: number;
  /** Delay before hiding, so a pointer can cross a small gap. */
  closeDelay?: number;
  offset?: number;
}

/**
 * A tooltip.
 *
 * Shown on hover AND on keyboard focus — a tooltip that only responds to the
 * pointer is invisible to anyone navigating by keyboard, which is the usual way
 * this component fails.
 *
 * The tooltip is referenced with `aria-describedby`, so it supplements the
 * trigger's own name rather than replacing it. A control whose only label is a
 * tooltip has no accessible name at all when the tooltip is hidden, so an
 * icon-only button still needs its own `aria-label`.
 *
 *   <button class="pg-btn" aria-label="Delete" data-pg-tooltip="#tip">…</button>
 *   <div class="pg-tooltip" id="tip" role="tooltip">Delete this invoice</div>
 */
export class Tooltip implements Behavior {
  readonly element: HTMLElement;
  readonly trigger: HTMLElement;

  #bindings = new Bindings();
  #floating: Floating;
  #showTimer = 0;
  #hideTimer = 0;
  #options: Required<TooltipOptions>;

  private constructor(trigger: HTMLElement, tip: HTMLElement, options: TooltipOptions) {
    this.trigger = trigger;
    this.element = tip;
    this.#options = {
      placement: options.placement ?? "top",
      delay: options.delay ?? 250,
      closeDelay: options.closeDelay ?? 100,
      offset: options.offset ?? 6,
    };

    const b = this.#bindings;

    this.#floating = new Floating(
      trigger,
      tip,
      { placement: this.#options.placement, offset: this.#options.offset, arrowSize: 6 },
      b,
      // `manual`, not `auto`: an auto popover closes any other open popover,
      // so a tooltip on a control inside an open menu would dismiss the menu.
      "manual"
    );

    if (!tip.hasAttribute("role")) b.setAttribute(tip, "role", "tooltip");

    // Describe, never label. Preserve any existing description.
    const existing = trigger.getAttribute("aria-describedby");
    if (tip.id && !existing?.split(/\s+/).includes(tip.id)) {
      b.setAttribute(trigger, "aria-describedby", existing ? `${existing} ${tip.id}` : tip.id);
    }

    b.on<HTMLElement, MouseEvent>(trigger, "pointerenter", () => this.#scheduleShow());
    b.on<HTMLElement, MouseEvent>(trigger, "pointerleave", () => this.#scheduleHide());
    b.on<HTMLElement, FocusEvent>(trigger, "focus", () => this.show());
    b.on<HTMLElement, FocusEvent>(trigger, "blur", () => this.hide());

    // A pointer moving onto the tooltip itself keeps it open, so its content
    // can be read or selected.
    b.on<HTMLElement, MouseEvent>(tip, "pointerenter", () => clearTimeout(this.#hideTimer));
    b.on<HTMLElement, MouseEvent>(tip, "pointerleave", () => this.#scheduleHide());

    // Escape must dismiss a tooltip even while the trigger keeps focus.
    b.on<Document, KeyboardEvent>(document, "keydown", (event) => {
      if (event.key === "Escape" && this.isOpen) this.hide();
    });

    b.add(() => {
      clearTimeout(this.#showTimer);
      clearTimeout(this.#hideTimer);
      this.#floating.destroy();
    });
  }

  static attach(
    trigger: HTMLElement,
    tip: HTMLElement,
    options: TooltipOptions = {}
  ): Tooltip {
    assertBrowser("Tooltip.attach");
    return new Tooltip(trigger, tip, options);
  }

  get isOpen(): boolean {
    return this.#floating.isOpen;
  }

  show(): void {
    clearTimeout(this.#showTimer);
    clearTimeout(this.#hideTimer);
    if (this.isOpen) return;
    this.#floating.show();
    emit(this.element, "pg:tooltip:show");
  }

  hide(): void {
    clearTimeout(this.#showTimer);
    clearTimeout(this.#hideTimer);
    if (!this.isOpen) return;
    this.#floating.hide();
    emit(this.element, "pg:tooltip:hide");
  }

  detach(): void {
    this.#bindings.destroy();
  }

  #scheduleShow(): void {
    clearTimeout(this.#hideTimer);
    clearTimeout(this.#showTimer);
    this.#showTimer = window.setTimeout(() => this.show(), this.#options.delay);
  }

  #scheduleHide(): void {
    clearTimeout(this.#showTimer);
    clearTimeout(this.#hideTimer);
    this.#hideTimer = window.setTimeout(() => this.hide(), this.#options.closeDelay);
  }
}

export { supportsPopover };
