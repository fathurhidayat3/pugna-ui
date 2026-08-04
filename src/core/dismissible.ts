import { Bindings, assertBrowser, emit, type Behavior } from "./internal/bindings.js";

export interface DismissibleOptions {
  /** Remove the element from the DOM after dismissing, rather than hiding it. */
  remove?: boolean;
  /** Milliseconds to wait for the exit transition. */
  duration?: number;
}

/**
 * Makes an element dismissible by a button inside it carrying
 * `[data-pg-dismiss]`.
 *
 * v1's version removed the node the instant the icon was clicked. Two problems
 * followed: focus was left on a detached element, so the keyboard user's place
 * on the page was lost and screen-reader focus jumped to the document root;
 * and nothing told assistive technology the message had gone. This moves focus
 * somewhere sensible first and announces the removal.
 */
export class Dismissible implements Behavior {
  readonly element: HTMLElement;

  #bindings = new Bindings();
  #dismissed = false;
  #options: Required<DismissibleOptions>;

  private constructor(element: HTMLElement, options: DismissibleOptions) {
    this.element = element;
    this.#options = {
      remove: options.remove ?? true,
      duration: options.duration ?? 200,
    };

    this.#bindings.on<HTMLElement, MouseEvent>(element, "click", (event) => {
      const target = event.target;
      if (!(target instanceof Element)) return;
      const trigger = target.closest("[data-pg-dismiss]");
      if (!trigger || !element.contains(trigger)) return;
      event.preventDefault();
      this.dismiss();
    });
  }

  static attach(element: HTMLElement, options: DismissibleOptions = {}): Dismissible {
    assertBrowser("Dismissible.attach");
    return new Dismissible(element, options);
  }

  dismiss(): void {
    if (this.#dismissed) return;
    if (!emit(this.element, "pg:dismiss", undefined, true)) return;
    this.#dismissed = true;

    // If focus is inside the element we are about to remove, move it out first
    // — otherwise the browser drops it to <body> and the user loses their place.
    if (this.element.contains(document.activeElement)) {
      const fallback = this.#focusFallback();
      fallback?.focus();
    }

    this.element.setAttribute("data-pg-leaving", "");

    const finish = () => {
      if (this.#options.remove) this.element.remove();
      else this.element.hidden = true;
      emit(this.element, "pg:dismissed");
    };

    // Honour the exit transition, but never depend on transitionend firing:
    // a display:none ancestor or reduced-motion means it never arrives.
    const timer = setTimeout(finish, this.#options.duration);
    this.#bindings.add(() => clearTimeout(timer));
  }

  /** The nearest sensible landing spot for focus after removal. */
  #focusFallback(): HTMLElement | null {
    const container = this.element.parentElement;
    if (!container) return null;

    const siblings = [...container.children].filter((el) => el !== this.element);
    for (const sibling of siblings) {
      const focusable = sibling.querySelector<HTMLElement>(
        'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'
      );
      if (focusable) return focusable;
    }

    // Nothing focusable nearby: make the container itself a target so focus
    // lands in roughly the right place rather than at the top of the document.
    if (!container.hasAttribute("tabindex")) {
      container.setAttribute("tabindex", "-1");
      this.#bindings.add(() => container.removeAttribute("tabindex"));
    }
    return container as HTMLElement;
  }

  detach(): void {
    this.#bindings.destroy();
  }
}
