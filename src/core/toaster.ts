import { Bindings, assertBrowser, emit, type Behavior } from "./internal/bindings.js";

export interface ToastOptions {
  /** Milliseconds before auto-dismiss. 0 or Infinity keeps it until dismissed. */
  duration?: number;
}

export interface ToasterOptions {
  /** Default duration for toasts that do not specify one. */
  duration?: number;
  /** Oldest toasts beyond this count are dismissed to keep the stack readable. */
  limit?: number;
}

export interface ToastHandle {
  readonly element: HTMLElement;
  dismiss(): void;
}

const DEFAULTS: Required<ToasterOptions> = {
  duration: 5000,
  limit: 4,
};

/**
 * Manages a stack of transient notifications.
 *
 * Pugna does not build the toast markup. Per CONTEXT.md a Behavior attaches to
 * DOM the consumer owns, and that holds here: `show()` takes a node the caller
 * has produced — from a `<template>`, a framework render, or by hand. This
 * class owns the region, the timers, the pause-on-hover, the exit, and the
 * stack limit.
 *
 * The region itself must carry the live-region attributes and must already be
 * in the document before anything is added to it. A live region created and
 * populated in the same frame is not announced by most screen readers, which is
 * the usual reason "the toast is silent" bugs are hard to pin down.
 *
 *   <div class="pg-toast-region" role="region" aria-live="polite"
 *        aria-label="Notifications"></div>
 */
export class Toaster implements Behavior {
  readonly element: HTMLElement;
  readonly options: Required<ToasterOptions>;

  #bindings = new Bindings();
  /** Per-toast timing state, keyed by the node the consumer gave us. */
  #timers = new Map<HTMLElement, { id: number; remaining: number; startedAt: number }>();
  #paused = false;

  private constructor(region: HTMLElement, options: ToasterOptions) {
    this.element = region;
    this.options = { ...DEFAULTS, ...options };

    const b = this.#bindings;

    // Reading a toast should not be a race against its own timer.
    b.on<HTMLElement, PointerEvent>(region, "pointerenter", () => this.pause());
    b.on<HTMLElement, PointerEvent>(region, "pointerleave", () => this.resume());
    b.on<HTMLElement, FocusEvent>(region, "focusin", () => this.pause());
    b.on<HTMLElement, FocusEvent>(region, "focusout", (event) => {
      // Only resume once focus has actually left the region.
      const next = event.relatedTarget;
      if (next instanceof Node && region.contains(next)) return;
      this.resume();
    });

    b.on<HTMLElement, MouseEvent>(region, "click", (event) => {
      const target = event.target;
      if (!(target instanceof Element)) return;
      const trigger = target.closest("[data-pg-dismiss='toast']");
      if (!trigger) return;
      const toast = trigger.closest<HTMLElement>("[data-pg-toast]");
      if (toast) this.dismiss(toast);
    });

    b.add(() => this.clear());
  }

  static attach(region: HTMLElement, options: ToasterOptions = {}): Toaster {
    assertBrowser("Toaster.attach");
    return new Toaster(region, options);
  }

  /** Adds a consumer-built node to the stack. */
  show(toast: HTMLElement, options: ToastOptions = {}): ToastHandle {
    toast.dataset.pgToast = "";
    this.element.appendChild(toast);

    // Trim the oldest first, so the newest — the one the user is most likely
    // waiting for — is never the one thrown away.
    const live = this.#live();
    if (live.length > this.options.limit) {
      for (const old of live.slice(0, live.length - this.options.limit)) {
        this.dismiss(old);
      }
    }

    const duration = options.duration ?? this.options.duration;
    if (Number.isFinite(duration) && duration > 0) {
      this.#arm(toast, duration);
    }

    emit(toast, "pg:toast:show");
    return { element: toast, dismiss: () => this.dismiss(toast) };
  }

  dismiss(toast: HTMLElement): void {
    if (!toast.isConnected || toast.hasAttribute("data-pg-leaving")) return;

    this.#clearTimer(toast);
    toast.setAttribute("data-pg-leaving", "");
    emit(toast, "pg:toast:dismiss");

    // Wait for the exit transition, but never trust it to fire: a toast in a
    // background tab, or one whose transition is zeroed by reduced motion, must
    // still be removed.
    let done = false;
    const remove = () => {
      if (done) return;
      done = true;
      toast.remove();
    };

    const styles = getComputedStyle(toast);
    const duration = parseFloat(styles.transitionDuration) || 0;

    if (duration > 0) {
      toast.addEventListener("transitionend", remove, { once: true });
      window.setTimeout(remove, duration * 1000 + 50);
    } else {
      remove();
    }
  }

  /** Holds every running timer, e.g. while the pointer is over the stack. */
  pause(): void {
    if (this.#paused) return;
    this.#paused = true;
    for (const [toast, timer] of this.#timers) {
      clearTimeout(timer.id);
      timer.remaining = Math.max(0, timer.remaining - (Date.now() - timer.startedAt));
      toast.setAttribute("data-pg-paused", "");
    }
  }

  resume(): void {
    if (!this.#paused) return;
    this.#paused = false;
    for (const [toast, timer] of [...this.#timers]) {
      toast.removeAttribute("data-pg-paused");
      this.#arm(toast, timer.remaining);
    }
  }

  clear(): void {
    for (const toast of this.#live()) this.dismiss(toast);
  }

  detach(): void {
    this.#bindings.destroy();
  }

  #live(): HTMLElement[] {
    return [...this.element.querySelectorAll<HTMLElement>("[data-pg-toast]")].filter(
      (toast) => !toast.hasAttribute("data-pg-leaving")
    );
  }

  #arm(toast: HTMLElement, remaining: number): void {
    this.#clearTimer(toast);
    const id = window.setTimeout(() => this.dismiss(toast), remaining);
    this.#timers.set(toast, { id, remaining, startedAt: Date.now() });
  }

  #clearTimer(toast: HTMLElement): void {
    const timer = this.#timers.get(toast);
    if (!timer) return;
    clearTimeout(timer.id);
    this.#timers.delete(toast);
  }
}
