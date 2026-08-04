import { Bindings, assertBrowser, emit, type Behavior } from "./internal/bindings.js";
import { lockScroll, unlockScroll } from "./internal/scroll-lock.js";

export type ModalCloseReason = "escape" | "backdrop" | "dismiss" | "api" | "detach";

export interface ModalOptions {
  /** Esc closes the dialog. Set false for flows that must be completed. */
  closeOnEscape?: boolean;
  /** Clicking the backdrop closes the dialog. */
  closeOnBackdrop?: boolean;
  /** Prevent the page behind from scrolling while open. */
  lockScroll?: boolean;
}

const DEFAULTS: Required<ModalOptions> = {
  closeOnEscape: true,
  closeOnBackdrop: true,
  lockScroll: true,
};

/**
 * Modal dialog.
 *
 * Requires a native `<dialog>`. That is a deliberate constraint: `showModal()`
 * gives correct focus containment, focus restore, top-layer stacking above any
 * z-index, inertness of the rest of the page, and Esc handling — all of which
 * a hand-rolled `div[role=dialog]` has to reimplement and usually gets wrong.
 * v1's modal had none of them: no focus trap, no Esc, no scroll lock, and no
 * focus restore, so a keyboard user could tab straight out of the dialog into
 * the page behind it.
 *
 * This class adds only what the platform does not: scroll locking, closing on
 * backdrop click, dismiss triggers, and a cancelable close event.
 *
 * ```ts
 * const modal = Modal.attach(document.querySelector("#confirm")!);
 * modal.open();
 * modal.element.addEventListener("pg:modal:request-close", (e) => {
 *   if (formIsDirty) e.preventDefault();
 * });
 * ```
 */
export class Modal implements Behavior {
  readonly element: HTMLDialogElement;
  readonly options: Required<ModalOptions>;

  #bindings = new Bindings();
  #locked = false;
  /** What we believe the dialog's state to be, so close is handled exactly once. */
  #opened = false;

  private constructor(element: HTMLDialogElement, options: ModalOptions) {
    this.element = element;
    this.options = { ...DEFAULTS, ...options };

    const b = this.#bindings;

    // Esc fires `cancel` before closing. Always prevent the native close so
    // the request-close event gets a say, then decide.
    b.on<HTMLDialogElement, Event>(element, "cancel", (event) => {
      event.preventDefault();
      if (this.options.closeOnEscape) this.#requestClose("escape");
    });

    b.on<HTMLDialogElement, MouseEvent>(element, "click", (event) => {
      const target = event.target as Node | null;

      // Dismiss triggers anywhere inside the dialog.
      if (target instanceof Element) {
        const dismiss = target.closest("[data-pg-dismiss='modal']");
        if (dismiss && element.contains(dismiss)) {
          this.#requestClose("dismiss");
          return;
        }
      }

      if (!this.options.closeOnBackdrop) return;
      // A click on the ::backdrop is reported against the dialog itself, but so
      // is a click on the dialog's own padding — so compare against its box
      // rather than trusting the target alone.
      if (target !== element) return;
      const box = element.getBoundingClientRect();
      const inside =
        event.clientX >= box.left &&
        event.clientX <= box.right &&
        event.clientY >= box.top &&
        event.clientY <= box.bottom;
      if (!inside) this.#requestClose("backdrop");
    });

    // Catches closes we did not drive — a <form method="dialog"> submit, or a
    // consumer calling element.close() directly.
    b.on<HTMLDialogElement, Event>(element, "close", () => this.#handleClosed());

    b.add(() => {
      if (element.open) element.close();
      this.#opened = false;
      this.#releaseScroll();
    });
  }

  /** Attach to an existing `<dialog>`. Never creates markup. */
  static attach(element: HTMLDialogElement, options: ModalOptions = {}): Modal {
    assertBrowser("Modal.attach");
    if (!(element instanceof HTMLDialogElement)) {
      throw new TypeError(
        "Pugna: Modal.attach expects a <dialog> element. Wrap your modal " +
          "markup in <dialog class=\"pg-modal\"> so it gets the platform's " +
          "focus containment and top-layer stacking."
      );
    }
    return new Modal(element, options);
  }

  get isOpen(): boolean {
    return this.element.open;
  }

  open(): void {
    if (this.element.open) return;
    if (this.options.lockScroll && !this.#locked) {
      lockScroll();
      this.#locked = true;
    }
    this.#opened = true;
    this.element.showModal();
    emit(this.element, "pg:modal:open");
  }

  /** Close directly, skipping `pg:modal:request-close`. */
  close(returnValue?: string): void {
    if (!this.element.open) return;
    this.element.close(returnValue);
    // Reconcile immediately rather than waiting for the `close` event. That
    // event is queued rather than fired synchronously, and some engines do not
    // fire it for a programmatic close() at all — relying on it stranded the
    // page scroll lock permanently. #handleClosed is idempotent, so the event
    // firing afterwards is harmless.
    this.#handleClosed();
  }

  toggle(): void {
    this.element.open ? this.close() : this.open();
  }

  detach(): void {
    this.#bindings.destroy();
  }

  /** Asks permission to close; consumers may cancel the event to refuse. */
  #requestClose(reason: ModalCloseReason): void {
    const allowed = emit(this.element, "pg:modal:request-close", { reason }, true);
    if (allowed) this.close();
  }

  /** Runs the close side effects exactly once, whichever path got us here. */
  #handleClosed(): void {
    if (!this.#opened) return;
    this.#opened = false;
    this.#releaseScroll();
    emit(this.element, "pg:modal:close", { returnValue: this.element.returnValue });
  }

  #releaseScroll(): void {
    if (!this.#locked) return;
    this.#locked = false;
    unlockScroll();
  }
}
