/**
 * The mechanism that makes `detach()` trustworthy.
 *
 * Every Behavior routes its listeners and attribute writes through a Bindings
 * instance. Because registration and reversal are the same call, a Behavior
 * physically cannot add something it forgets to remove — which is the failure
 * mode that makes a design system leak inside client-side routing.
 */
export class Bindings {
  #cleanups: Array<() => void> = [];
  #destroyed = false;

  /** Add a listener that is removed on destroy. */
  on<T extends EventTarget, E extends Event = Event>(
    target: T,
    type: string,
    handler: (event: E) => void,
    options?: AddEventListenerOptions
  ): void {
    const listener = handler as EventListener;
    target.addEventListener(type, listener, options);
    this.#cleanups.push(() => target.removeEventListener(type, listener, options));
  }

  /**
   * Set an attribute, restoring whatever was there before on destroy —
   * including its absence. A Behavior that adds `role="dialog"` to a consumer's
   * element must not leave it behind.
   */
  setAttribute(element: Element, name: string, value: string): void {
    const had = element.hasAttribute(name);
    const previous = element.getAttribute(name);
    element.setAttribute(name, value);
    this.#cleanups.push(() => {
      if (had && previous !== null) element.setAttribute(name, previous);
      else element.removeAttribute(name);
    });
  }

  /** Register arbitrary teardown. */
  add(cleanup: () => void): void {
    this.#cleanups.push(cleanup);
  }

  get destroyed(): boolean {
    return this.#destroyed;
  }

  /** Reverse everything, most recent first. Safe to call more than once. */
  destroy(): void {
    if (this.#destroyed) return;
    this.#destroyed = true;
    for (let i = this.#cleanups.length - 1; i >= 0; i--) {
      this.#cleanups[i]?.();
    }
    this.#cleanups = [];
  }
}

/** Every Behavior in Pugna satisfies this. */
export interface Behavior {
  readonly element: HTMLElement;
  /** Reverses the attach. Idempotent. */
  detach(): void;
}

/**
 * Behaviors must never touch the DOM at import time — that is what makes a
 * package crash during server rendering. v1's scripts called
 * `document.querySelectorAll` at module scope and threw in Node. This guard
 * turns that mistake into a readable error instead of a stack trace.
 */
export function assertBrowser(context: string): void {
  if (typeof document === "undefined") {
    throw new Error(
      `Pugna: ${context} needs a DOM. Call it from a client-side lifecycle ` +
        `(useEffect, onMounted, onMount) rather than during server rendering.`
    );
  }
}

/** Dispatches a cancelable Pugna event and reports whether it was prevented. */
export function emit(
  element: HTMLElement,
  type: string,
  detail?: unknown,
  cancelable = false
): boolean {
  return element.dispatchEvent(
    new CustomEvent(type, { detail, cancelable, bubbles: true })
  );
}
