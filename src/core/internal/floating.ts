import { autoPosition, type PositionOptions, type PositionResult } from "./position.js";
import { Bindings } from "./bindings.js";

/**
 * Shared plumbing for anything that floats above the page: menu, tooltip,
 * popover.
 *
 * The element is a native popover, so the top layer, light dismiss, and Escape
 * come from the platform. That matters more than it sounds: a floating element
 * positioned inside the normal flow gets clipped by any ancestor with
 * `overflow: hidden` and has to fight for a z-index, which is the single most
 * common reason menus in a table or a card appear cut in half.
 *
 * This module owns only the parts the platform does not do: placing the
 * element, keeping it placed, and reflecting the resolved placement back onto
 * the DOM for the stylesheet to draw an arrow from.
 */

export interface FloatingHost {
  readonly anchor: HTMLElement;
  readonly floating: HTMLElement;
}

export type PopoverMode = "auto" | "manual";

/** True when the browser implements the popover API. */
export function supportsPopover(): boolean {
  return (
    typeof HTMLElement !== "undefined" &&
    Object.prototype.hasOwnProperty.call(HTMLElement.prototype, "popover")
  );
}

/**
 * Prepares an element to float. Returns a controller whose `show` positions it
 * and starts tracking, and whose `hide` stops.
 */
export class Floating {
  readonly anchor: HTMLElement;
  readonly element: HTMLElement;

  #options: PositionOptions;
  #stopTracking: (() => void) | null = null;
  #bindings: Bindings;
  #mode: PopoverMode;

  constructor(
    anchor: HTMLElement,
    element: HTMLElement,
    options: PositionOptions,
    bindings: Bindings,
    mode: PopoverMode = "auto"
  ) {
    this.anchor = anchor;
    this.element = element;
    this.#options = options;
    this.#bindings = bindings;
    this.#mode = mode;

    if (supportsPopover() && !element.hasAttribute("popover")) {
      bindings.setAttribute(element, "popover", mode);
    }

    // Fixed coordinates, so nothing depends on the offset parent.
    element.style.position = "fixed";
    element.style.margin = "0";
    bindings.add(() => {
      element.style.position = "";
      element.style.margin = "";
      element.style.insetInlineStart = "";
      element.style.insetBlockStart = "";
      element.style.removeProperty("--pg-arrow-offset");
    });
  }

  get isOpen(): boolean {
    return this.element.matches(":popover-open") || this.element.hasAttribute("data-pg-open");
  }

  show(): void {
    const el = this.element;

    if (supportsPopover()) {
      // showPopover throws if it is somehow already open; the guard keeps a
      // double-trigger from becoming an exception in consumer code.
      if (!el.matches(":popover-open")) el.showPopover();
    } else {
      // Without the popover API the element still needs to become visible.
      // It will not be in the top layer, which the stylesheet compensates for
      // with a z-index token.
      el.setAttribute("data-pg-open", "");
    }

    this.#stopTracking?.();
    this.#stopTracking = autoPosition(this.anchor, el, this.#options, (result) =>
      this.#apply(result)
    );
  }

  hide(): void {
    this.#stopTracking?.();
    this.#stopTracking = null;

    const el = this.element;
    if (supportsPopover()) {
      if (el.matches(":popover-open")) el.hidePopover();
    } else {
      el.removeAttribute("data-pg-open");
    }
  }

  /** Recompute now — after content changes, for example. */
  reposition(): void {
    if (!this.isOpen) return;
    this.show();
  }

  destroy(): void {
    this.#stopTracking?.();
    this.#stopTracking = null;
  }

  #apply(result: PositionResult): void {
    const el = this.element;
    el.style.insetInlineStart = `${result.x}px`;
    el.style.insetBlockStart = `${result.y}px`;
    // The stylesheet draws and rotates the arrow from these two.
    el.dataset.pgPlacement = result.placement;
    el.style.setProperty("--pg-arrow-offset", `${result.arrow}px`);
  }
}

export type { PositionOptions, PositionResult };
export { autoPosition };
