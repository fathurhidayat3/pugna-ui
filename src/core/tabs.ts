import { Bindings, assertBrowser, emit, type Behavior } from "./internal/bindings.js";

export interface TabsOptions {
  /**
   * `automatic` selects a tab as soon as it receives focus, which suits cheap
   * panels. `manual` waits for Enter or Space, which is correct when showing a
   * panel costs a network request.
   */
  activation?: "automatic" | "manual";
}

/**
 * Tabs, following the ARIA authoring practices.
 *
 * v1's implementation had no roles, no aria-selected, no keyboard support at
 * all, and detected nesting with
 * `parentElement.parentElement.parentElement.className`. Here the tabs are real
 * buttons and everything is scoped to one tablist, so a nested set is simply
 * another instance and needs no special case.
 *
 *   <div class="pg-tabs">
 *     <div class="pg-tabs__list" role="tablist">
 *       <button class="pg-tabs__tab" role="tab" id="t1" aria-controls="p1">One</button>
 *     </div>
 *     <div class="pg-tabs__panel" role="tabpanel" id="p1" aria-labelledby="t1">…</div>
 *   </div>
 */
export class Tabs implements Behavior {
  readonly element: HTMLElement;
  readonly list: HTMLElement;

  #bindings = new Bindings();
  #activation: "automatic" | "manual";

  private constructor(element: HTMLElement, list: HTMLElement, options: TabsOptions) {
    this.element = element;
    this.list = list;
    this.#activation = options.activation ?? "automatic";

    const b = this.#bindings;

    b.on<HTMLElement, MouseEvent>(list, "click", (event) => {
      const target = event.target;
      if (!(target instanceof Element)) return;
      const tab = target.closest<HTMLElement>('[role="tab"]');
      if (!tab || !this.tabs.includes(tab)) return;
      event.preventDefault();
      if (tab.hasAttribute("disabled")) return;
      this.select(tab);
    });

    b.on<HTMLElement, KeyboardEvent>(list, "keydown", (event) => {
      const tabs = this.tabs.filter((t) => !t.hasAttribute("disabled"));
      const current = document.activeElement as HTMLElement | null;
      const index = current ? tabs.indexOf(current) : -1;
      if (index === -1) return;

      const vertical = list.getAttribute("aria-orientation") === "vertical";
      const next = vertical ? "ArrowDown" : "ArrowRight";
      const previous = vertical ? "ArrowUp" : "ArrowLeft";

      let target: HTMLElement | undefined;
      switch (event.key) {
        case next:
          target = tabs[(index + 1) % tabs.length];
          break;
        case previous:
          target = tabs[(index - 1 + tabs.length) % tabs.length];
          break;
        case "Home":
          target = tabs[0];
          break;
        case "End":
          target = tabs[tabs.length - 1];
          break;
        case "Enter":
        case " ":
          if (this.#activation === "manual") {
            event.preventDefault();
            this.select(tabs[index]!);
          }
          return;
        default:
          return;
      }

      if (!target) return;
      event.preventDefault();
      target.focus();
      if (this.#activation === "automatic") this.select(target);
    });

    // Adopt whatever the server rendered, so the first paint is not overridden.
    const selected = this.tabs.find((t) => t.getAttribute("aria-selected") === "true");
    this.#apply(selected ?? this.tabs[0]);
  }

  static attach(element: HTMLElement, options: TabsOptions = {}): Tabs {
    assertBrowser("Tabs.attach");
    const list = element.querySelector<HTMLElement>('[role="tablist"]');
    if (!list) {
      throw new TypeError(
        'Pugna: Tabs.attach needs an element containing [role="tablist"].'
      );
    }
    return new Tabs(element, list, options);
  }

  /**
   * Only the tabs belonging to THIS tablist. Without the filter an outer
   * instance would also claim the tabs of a nested one.
   */
  get tabs(): HTMLElement[] {
    return [...this.list.querySelectorAll<HTMLElement>('[role="tab"]')].filter(
      (tab) => tab.closest('[role="tablist"]') === this.list
    );
  }

  get selected(): HTMLElement | undefined {
    return this.tabs.find((t) => t.getAttribute("aria-selected") === "true");
  }

  /** Select by element, by id, or by index. */
  select(target: HTMLElement | string | number): void {
    const tabs = this.tabs;
    const tab =
      typeof target === "number"
        ? tabs[target]
        : typeof target === "string"
          ? tabs.find((t) => t.id === target)
          : target;

    if (!tab || tab === this.selected) return;
    this.#apply(tab);
    emit(this.element, "pg:tabs:change", { tab, panel: this.#panelFor(tab) });
  }

  detach(): void {
    this.#bindings.destroy();
  }

  #apply(active: HTMLElement | undefined): void {
    for (const tab of this.tabs) {
      const isActive = tab === active;
      tab.setAttribute("aria-selected", String(isActive));
      // Roving tabindex: one stop for the whole tablist, then arrow keys.
      tab.tabIndex = isActive ? 0 : -1;

      const panel = this.#panelFor(tab);
      if (!panel) continue;
      panel.hidden = !isActive;
      // A visible panel is a tab stop so the keyboard user reaches its content.
      if (isActive && !panel.hasAttribute("tabindex")) panel.tabIndex = 0;
    }
  }

  #panelFor(tab: HTMLElement): HTMLElement | null {
    const id = tab.getAttribute("aria-controls");
    return id ? document.getElementById(id) : null;
  }
}
