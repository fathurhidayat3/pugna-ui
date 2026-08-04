import { Bindings, assertBrowser, emit, type Behavior } from "./internal/bindings.js";
import { lockScroll, unlockScroll } from "./internal/scroll-lock.js";

export type SidebarMode = "rail" | "drawer";
export type SidebarState = "expanded" | "collapsed" | "open";

export interface SidebarOptions {
  /** Start collapsed to the rail on desktop. */
  collapsed?: boolean;
}

const ATTR = "data-pg-sidebar";

/**
 * The admin shell's sidebar.
 *
 * Two modes, chosen by the stylesheet rather than by this file:
 *   rail   — wide screens; the toggle collapses the sidebar to an icon rail.
 *   drawer — narrow screens; the toggle slides it in over the content.
 *
 * The active mode is read from the `--pg-sidebar-mode` custom property, so the
 * breakpoint exists in exactly one place. v1 hard-coded `window.innerWidth >
 * 575.98` in its script while the stylesheet carried the same number
 * separately, leaving the two free to disagree.
 *
 * In drawer mode the main column is marked `inert`, which takes it out of the
 * tab order and the accessibility tree in one attribute — the platform's own
 * focus containment, rather than a hand-rolled trap that has to guess at what
 * is focusable.
 */
export class Sidebar implements Behavior {
  readonly element: HTMLElement;

  #bindings = new Bindings();
  #main: HTMLElement | null;
  #locked = false;
  #inerted = false;
  #lastFocused: HTMLElement | null = null;

  private constructor(element: HTMLElement, options: SidebarOptions) {
    this.element = element;
    this.#main = element.querySelector(".pg-app__main");

    if (options.collapsed) element.setAttribute(ATTR, "collapsed");

    const b = this.#bindings;

    // Toggles, scrim, and dismiss controls, all delegated so markup injected
    // later keeps working.
    b.on<HTMLElement, MouseEvent>(element, "click", (event) => {
      const target = event.target;
      if (!(target instanceof Element)) return;

      if (target.closest("[data-pg-sidebar-toggle]")) {
        event.preventDefault();
        this.toggle();
        return;
      }

      if (target.closest(".pg-app__scrim")) {
        this.close();
        return;
      }

      // Following a link in drawer mode should reveal the page behind it.
      if (this.mode === "drawer" && target.closest(".pg-nav__item[href]")) {
        this.close();
        return;
      }

      // Expandable nav groups.
      const group = target.closest<HTMLElement>(".pg-nav__item[aria-expanded]");
      if (group && element.contains(group)) {
        event.preventDefault();
        this.toggleGroup(group);
      }
    });

    b.on<HTMLElement, KeyboardEvent>(element, "keydown", (event) => {
      if (event.key === "Escape" && this.state === "open") {
        event.preventDefault();
        this.close();
      }
    });

    // Escape must work even when focus sits outside the sidebar subtree.
    b.on<Document, KeyboardEvent>(document, "keydown", (event) => {
      if (event.key === "Escape" && this.state === "open") this.close();
    });

    // Re-evaluate when the mode changes under us: a drawer left open while the
    // window widens would otherwise strand `inert` and the scroll lock, leaving
    // the main content untabbable and the page unscrollable on a desktop
    // layout. Both signals are used because ResizeObserver does not fire in
    // every environment that resizes the viewport (a background or
    // non-compositing tab, notably), and `resize` alone misses a container that
    // changes size without the window doing so.
    b.on<Window, UIEvent>(window, "resize", () => this.#syncMode());

    if (typeof ResizeObserver !== "undefined") {
      const observer = new ResizeObserver(() => this.#syncMode());
      observer.observe(document.documentElement);
      b.add(() => observer.disconnect());
    }

    b.add(() => {
      this.#releaseScroll();
      this.#setInert(false);
    });
  }

  static attach(element: HTMLElement, options: SidebarOptions = {}): Sidebar {
    assertBrowser("Sidebar.attach");
    return new Sidebar(element, options);
  }

  /** Which behaviour the stylesheet currently wants. */
  get mode(): SidebarMode {
    const value = getComputedStyle(this.element)
      .getPropertyValue("--pg-sidebar-mode")
      .trim();
    return value === "drawer" ? "drawer" : "rail";
  }

  get state(): SidebarState {
    return (this.element.getAttribute(ATTR) as SidebarState) || "expanded";
  }

  toggle(): void {
    if (this.mode === "drawer") {
      this.state === "open" ? this.close() : this.open();
    } else {
      this.state === "collapsed" ? this.expand() : this.collapse();
    }
  }

  /** Drawer mode: slide in over the content. */
  open(): void {
    if (this.mode !== "drawer" || this.state === "open") return;

    this.#lastFocused = document.activeElement as HTMLElement | null;
    this.#setState("open");

    lockScroll();
    this.#locked = true;
    this.#setInert(true);

    // Move focus into the drawer so the keyboard user is where the change is.
    const first = this.element.querySelector<HTMLElement>(
      '.pg-app__sidebar a[href], .pg-app__sidebar button:not([disabled])'
    );
    first?.focus();
  }

  close(): void {
    if (this.state !== "open") return;
    this.#setState("expanded");
    this.#releaseScroll();
    this.#setInert(false);

    // Return focus where it came from, unless the user has since moved it.
    if (this.#lastFocused?.isConnected) this.#lastFocused.focus();
    this.#lastFocused = null;
  }

  /** Rail mode: shrink to icons. */
  collapse(): void {
    if (this.mode !== "rail") return;
    this.#setState("collapsed");
    // A collapsed rail cannot show nested items, so their state is reset to
    // match what is actually visible.
    for (const group of this.element.querySelectorAll('[aria-expanded="true"]')) {
      group.setAttribute("aria-expanded", "false");
    }
  }

  expand(): void {
    if (this.mode !== "rail") return;
    this.#setState("expanded");
  }

  toggleGroup(trigger: HTMLElement): void {
    // The rail has no room for a sub-tree; expand the sidebar first so the
    // click does something visible rather than nothing.
    if (this.mode === "rail" && this.state === "collapsed") {
      this.expand();
    }
    const open = trigger.getAttribute("aria-expanded") === "true";
    trigger.setAttribute("aria-expanded", String(!open));
    emit(trigger, "pg:nav-group:toggle", { expanded: !open });
  }

  detach(): void {
    this.#bindings.destroy();
  }

  #setState(state: SidebarState): void {
    if (this.state === state) return;
    this.element.setAttribute(ATTR, state);
    emit(this.element, "pg:sidebar:change", { state, mode: this.mode });
  }

  /** Drops drawer-only side effects when the layout is no longer a drawer. */
  #syncMode(): void {
    if (this.mode === "rail" && this.state === "open") {
      this.#setState("expanded");
      this.#releaseScroll();
      this.#setInert(false);
    }
    if (this.mode === "drawer" && this.state === "collapsed") {
      this.#setState("expanded");
    }
  }

  #setInert(on: boolean): void {
    if (!this.#main || on === this.#inerted) return;
    this.#inerted = on;
    if (on) this.#main.setAttribute("inert", "");
    else this.#main.removeAttribute("inert");
  }

  #releaseScroll(): void {
    if (!this.#locked) return;
    this.#locked = false;
    unlockScroll();
  }
}
