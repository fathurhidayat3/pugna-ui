import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { Sidebar } from "./sidebar.js";

/**
 * The stylesheet owns the breakpoint and publishes the result as
 * `--pg-sidebar-mode`. Tests set that property directly, which is exactly the
 * channel the real stylesheet uses — so these exercise the production code
 * path rather than a mocked one.
 */
function setMode(app: HTMLElement, mode: "rail" | "drawer") {
  app.style.setProperty("--pg-sidebar-mode", mode);
}

let app: HTMLElement;
let toggle: HTMLButtonElement;
const created: Sidebar[] = [];

function attach(options?: Parameters<typeof Sidebar.attach>[1]) {
  const sidebar = Sidebar.attach(app, options);
  created.push(sidebar);
  return sidebar;
}

beforeEach(() => {
  document.body.innerHTML = `
    <div class="pg-app">
      <div class="pg-app__scrim"></div>
      <aside class="pg-app__sidebar">
        <a class="pg-app__brand" href="#">Brand</a>
        <nav class="pg-nav">
          <ul class="pg-nav__list">
            <li><a class="pg-nav__item" href="/page" aria-current="page"><span>Dashboard</span></a></li>
            <li>
              <button class="pg-nav__item" type="button" aria-expanded="false">Reports</button>
              <div class="pg-nav__subnav"><div><ul class="pg-nav__list">
                <li><a class="pg-nav__item" href="/revenue"><span>Revenue</span></a></li>
              </ul></div></div>
            </li>
          </ul>
        </nav>
      </aside>
      <div class="pg-app__main">
        <button id="toggle" data-pg-sidebar-toggle>Menu</button>
        <main><a href="/elsewhere">Content link</a></main>
      </div>
    </div>`;
  app = document.querySelector(".pg-app")!;
  toggle = document.getElementById("toggle") as HTMLButtonElement;
  document.body.style.overflow = "";
  setMode(app, "rail");
});

afterEach(() => {
  for (const s of created) s.detach();
  created.length = 0;
  document.body.innerHTML = "";
});

describe("mode", () => {
  it("reads the mode the stylesheet published", () => {
    const sidebar = attach();
    expect(sidebar.mode).toBe("rail");
    setMode(app, "drawer");
    expect(sidebar.mode).toBe("drawer");
  });
});

describe("rail mode", () => {
  it("toggles between expanded and collapsed", () => {
    const sidebar = attach();
    expect(sidebar.state).toBe("expanded");

    toggle.click();
    expect(sidebar.state).toBe("collapsed");

    toggle.click();
    expect(sidebar.state).toBe("expanded");
  });

  it("never locks scroll or inerts the page", () => {
    attach();
    toggle.click();
    expect(document.body.style.overflow).toBe("");
    expect(document.querySelector(".pg-app__main")!.hasAttribute("inert")).toBe(false);
  });

  it("closes open nav groups when collapsing, since the rail cannot show them", () => {
    const sidebar = attach();
    const group = app.querySelector<HTMLElement>("[aria-expanded]")!;
    group.click();
    expect(group.getAttribute("aria-expanded")).toBe("true");

    sidebar.collapse();
    expect(group.getAttribute("aria-expanded")).toBe("false");
  });

  it("expands the rail when a group is activated from it", () => {
    const sidebar = attach({ collapsed: true });
    expect(sidebar.state).toBe("collapsed");

    app.querySelector<HTMLElement>("[aria-expanded]")!.click();
    expect(sidebar.state).toBe("expanded");
  });
});

describe("drawer mode", () => {
  beforeEach(() => setMode(app, "drawer"));

  it("opens, inerts the main column, and locks scroll", () => {
    const sidebar = attach();
    toggle.click();

    expect(sidebar.state).toBe("open");
    expect(document.querySelector(".pg-app__main")!.hasAttribute("inert")).toBe(true);
    expect(document.body.style.overflow).toBe("hidden");
  });

  it("moves focus into the drawer and restores it on close", () => {
    const sidebar = attach();
    toggle.focus();
    toggle.click();
    expect(app.querySelector(".pg-app__sidebar")!.contains(document.activeElement)).toBe(true);

    sidebar.close();
    expect(document.activeElement).toBe(toggle);
  });

  it("closes on Escape", () => {
    const sidebar = attach();
    toggle.click();
    document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    expect(sidebar.state).not.toBe("open");
  });

  it("closes when the scrim is clicked", () => {
    const sidebar = attach();
    toggle.click();
    app.querySelector<HTMLElement>(".pg-app__scrim")!.click();
    expect(sidebar.state).not.toBe("open");
  });

  it("closes when a navigation link is followed, revealing the page behind", () => {
    const sidebar = attach();
    toggle.click();
    app.querySelector<HTMLElement>('.pg-nav__item[href="/revenue"]')!.click();
    expect(sidebar.state).not.toBe("open");
  });
});

describe("mode changes while open", () => {
  it("releases inert and the scroll lock when the viewport grows past the breakpoint", () => {
    setMode(app, "drawer");
    const sidebar = attach();
    toggle.click();
    expect(document.body.style.overflow).toBe("hidden");

    // The stylesheet flips the mode; the browser then fires resize.
    setMode(app, "rail");
    window.dispatchEvent(new Event("resize"));

    expect(sidebar.state).toBe("expanded");
    expect(document.querySelector(".pg-app__main")!.hasAttribute("inert")).toBe(false);
    expect(document.body.style.overflow).toBe("");
  });

  it("drops the rail state when the viewport shrinks into drawer mode", () => {
    const sidebar = attach({ collapsed: true });
    expect(sidebar.state).toBe("collapsed");

    setMode(app, "drawer");
    window.dispatchEvent(new Event("resize"));

    expect(sidebar.state).toBe("expanded");
  });
});

describe("detach", () => {
  it("releases inert and the scroll lock", () => {
    setMode(app, "drawer");
    const sidebar = attach();
    toggle.click();

    sidebar.detach();
    expect(document.querySelector(".pg-app__main")!.hasAttribute("inert")).toBe(false);
    expect(document.body.style.overflow).toBe("");
  });

  it("stops responding to the toggle", () => {
    const sidebar = attach();
    sidebar.detach();
    toggle.click();
    expect(app.getAttribute("data-pg-sidebar")).toBeNull();
  });
});
