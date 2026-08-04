import { Bindings, assertBrowser, emit, type Behavior } from "./internal/bindings.js";
import { Floating, supportsPopover } from "./internal/floating.js";
import type { Placement } from "./internal/position.js";

export interface MenuOptions {
  placement?: Placement;
  offset?: number;
}

const ITEM_SELECTOR = '[role="menuitem"], [role="menuitemcheckbox"], [role="menuitemradio"]';

/**
 * A dropdown menu.
 *
 * The menu is a native popover, so the top layer, light dismiss, and Escape are
 * the platform's job. v1's dropdown was positioned inside the normal flow,
 * which meant any ancestor with `overflow: hidden` — a card, a table wrapper —
 * clipped it in half.
 *
 *   <button class="pg-btn" data-pg-menu="#actions">Actions</button>
 *   <div class="pg-menu" id="actions" role="menu">
 *     <button class="pg-menu__item" role="menuitem">Rename</button>
 *   </div>
 */
export class Menu implements Behavior {
  readonly element: HTMLElement;
  readonly trigger: HTMLElement;

  #bindings = new Bindings();
  #floating: Floating;
  /** Accumulated keystrokes for type-ahead, cleared after a pause. */
  #search = "";
  #searchTimer = 0;

  private constructor(trigger: HTMLElement, menu: HTMLElement, options: MenuOptions) {
    this.trigger = trigger;
    this.element = menu;

    const b = this.#bindings;

    this.#floating = new Floating(
      trigger,
      menu,
      { placement: options.placement ?? "bottom-start", offset: options.offset ?? 6 },
      b,
      "auto"
    );

    if (!menu.hasAttribute("role")) b.setAttribute(menu, "role", "menu");
    b.setAttribute(trigger, "aria-haspopup", "menu");
    b.setAttribute(trigger, "aria-expanded", "false");
    if (menu.id) b.setAttribute(trigger, "aria-controls", menu.id);

    b.on<HTMLElement, MouseEvent>(trigger, "click", (event) => {
      event.preventDefault();
      this.toggle();
    });

    b.on<HTMLElement, KeyboardEvent>(trigger, "keydown", (event) => {
      if (event.key === "ArrowDown" || event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        this.open();
        this.#focusItem(0);
      } else if (event.key === "ArrowUp") {
        event.preventDefault();
        this.open();
        this.#focusItem(-1);
      }
    });

    b.on<HTMLElement, KeyboardEvent>(menu, "keydown", (event) => this.#onMenuKey(event));

    b.on<HTMLElement, MouseEvent>(menu, "click", (event) => {
      const target = event.target;
      if (!(target instanceof Element)) return;
      const item = target.closest<HTMLElement>(ITEM_SELECTOR);
      if (!item || item.hasAttribute("disabled") || item.getAttribute("aria-disabled") === "true") {
        return;
      }
      emit(menu, "pg:menu:select", { item, value: item.dataset.pgValue });
      this.close({ restoreFocus: true });
    });

    /**
     * The popover can close without us: light dismiss, Escape, or another
     * popover opening. Listening to `toggle` is what keeps aria-expanded
     * truthful in those cases rather than only when we drive it ourselves.
     */
    if (supportsPopover()) {
      b.on<HTMLElement, Event>(menu, "toggle", (event) => {
        const open = (event as ToggleEvent).newState === "open";
        trigger.setAttribute("aria-expanded", String(open));
        emit(menu, open ? "pg:menu:open" : "pg:menu:close");
        if (!open) this.#floating.destroy();
      });
    }

    b.add(() => {
      this.#floating.destroy();
      clearTimeout(this.#searchTimer);
    });
  }

  static attach(trigger: HTMLElement, menu: HTMLElement, options: MenuOptions = {}): Menu {
    assertBrowser("Menu.attach");
    return new Menu(trigger, menu, options);
  }

  get isOpen(): boolean {
    return this.#floating.isOpen;
  }

  get items(): HTMLElement[] {
    return [...this.element.querySelectorAll<HTMLElement>(ITEM_SELECTOR)].filter(
      (item) =>
        !item.hasAttribute("disabled") && item.getAttribute("aria-disabled") !== "true"
    );
  }

  open(): void {
    if (this.isOpen) return;
    this.#floating.show();
    this.trigger.setAttribute("aria-expanded", "true");
    if (!supportsPopover()) emit(this.element, "pg:menu:open");
  }

  close({ restoreFocus = false } = {}): void {
    if (!this.isOpen) return;
    this.#floating.hide();
    this.trigger.setAttribute("aria-expanded", "false");
    if (!supportsPopover()) emit(this.element, "pg:menu:close");
    if (restoreFocus) this.trigger.focus();
  }

  toggle(): void {
    this.isOpen ? this.close({ restoreFocus: true }) : this.open();
  }

  detach(): void {
    this.#bindings.destroy();
  }

  #onMenuKey(event: KeyboardEvent): void {
    const items = this.items;
    if (items.length === 0) return;

    const active = document.activeElement as HTMLElement | null;
    const index = active ? items.indexOf(active) : -1;

    switch (event.key) {
      case "ArrowDown":
        event.preventDefault();
        this.#focusItem(index + 1 >= items.length ? 0 : index + 1);
        return;
      case "ArrowUp":
        event.preventDefault();
        this.#focusItem(index <= 0 ? items.length - 1 : index - 1);
        return;
      case "Home":
        event.preventDefault();
        this.#focusItem(0);
        return;
      case "End":
        event.preventDefault();
        this.#focusItem(-1);
        return;
      case "Tab":
        // Tabbing out of a menu closes it, per the authoring practices.
        this.close();
        return;
      case "Escape":
        // The platform handles this for an auto popover, but not when the
        // popover API is missing.
        if (!supportsPopover()) {
          event.preventDefault();
          this.close({ restoreFocus: true });
        }
        return;
      default:
        break;
    }

    // Type-ahead: a printable character jumps to the next item starting with
    // the accumulated string, which is how native menus behave.
    if (event.key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey) {
      this.#typeAhead(event.key, items, index);
    }
  }

  #typeAhead(char: string, items: HTMLElement[], from: number): void {
    clearTimeout(this.#searchTimer);
    this.#search += char.toLowerCase();
    this.#searchTimer = window.setTimeout(() => (this.#search = ""), 500);

    const labels = items.map((item) => (item.textContent ?? "").trim().toLowerCase());
    // Start after the current item so repeated presses cycle through matches.
    for (let step = 1; step <= items.length; step++) {
      const candidate = (from + step + items.length) % items.length;
      if (labels[candidate]?.startsWith(this.#search)) {
        this.#focusItem(candidate);
        return;
      }
    }
  }

  /** Focus by index; negative counts from the end. */
  #focusItem(index: number): void {
    const items = this.items;
    if (items.length === 0) return;
    const target = index < 0 ? items[items.length + index] : items[index];
    target?.focus();
  }
}
