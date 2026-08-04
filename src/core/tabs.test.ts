import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { Tabs } from "./tabs.js";

function markup(prefix: string, count = 3, orientation?: "vertical") {
  const tabs = Array.from({ length: count }, (_, i) => {
    const n = i + 1;
    return `<button class="pg-tabs__tab" role="tab" id="${prefix}t${n}" aria-controls="${prefix}p${n}">Tab ${n}</button>`;
  }).join("");
  const panels = Array.from({ length: count }, (_, i) => {
    const n = i + 1;
    return `<div class="pg-tabs__panel" role="tabpanel" id="${prefix}p${n}" aria-labelledby="${prefix}t${n}">Panel ${n}</div>`;
  }).join("");
  return `<div class="pg-tabs" id="${prefix}root">
    <div class="pg-tabs__list" role="tablist" ${orientation ? 'aria-orientation="vertical"' : ""}>${tabs}</div>
    ${panels}
  </div>`;
}

let root: HTMLElement;
const created: Tabs[] = [];

function attach(el = root, options?: Parameters<typeof Tabs.attach>[1]) {
  const t = Tabs.attach(el, options);
  created.push(t);
  return t;
}

const key = (el: Element, k: string) =>
  el.dispatchEvent(new KeyboardEvent("keydown", { key: k, bubbles: true }));

beforeEach(() => {
  document.body.innerHTML = markup("a-");
  root = document.getElementById("a-root")!;
});

afterEach(() => {
  for (const t of created) t.detach();
  created.length = 0;
  document.body.innerHTML = "";
});

describe("initial state", () => {
  it("selects the first tab when the markup names none", () => {
    const tabs = attach();
    expect(tabs.selected?.id).toBe("a-t1");
    expect(document.getElementById("a-p1")!.hidden).toBe(false);
    expect(document.getElementById("a-p2")!.hidden).toBe(true);
  });

  it("adopts the tab the server rendered as selected", () => {
    document.getElementById("a-t3")!.setAttribute("aria-selected", "true");
    const tabs = attach();
    expect(tabs.selected?.id).toBe("a-t3");
    expect(document.getElementById("a-p3")!.hidden).toBe(false);
  });

  it("gives the tablist a single tab stop", () => {
    attach();
    const indices = [...root.querySelectorAll('[role="tab"]')].map((t) => (t as HTMLElement).tabIndex);
    expect(indices).toEqual([0, -1, -1]);
  });

  it("rejects an element with no tablist", () => {
    const bare = document.createElement("div");
    expect(() => Tabs.attach(bare)).toThrow(/tablist/);
  });
});

describe("selection", () => {
  it("selects on click and moves the tab stop", () => {
    const tabs = attach();
    document.getElementById("a-t2")!.click();

    expect(tabs.selected?.id).toBe("a-t2");
    expect(document.getElementById("a-p2")!.hidden).toBe(false);
    expect(document.getElementById("a-p1")!.hidden).toBe(true);
    expect((document.getElementById("a-t2") as HTMLElement).tabIndex).toBe(0);
    expect((document.getElementById("a-t1") as HTMLElement).tabIndex).toBe(-1);
  });

  it("selects by id and by index", () => {
    const tabs = attach();
    tabs.select("a-t3");
    expect(tabs.selected?.id).toBe("a-t3");
    tabs.select(1);
    expect(tabs.selected?.id).toBe("a-t2");
  });

  it("emits pg:tabs:change once per real change", () => {
    const tabs = attach();
    const changed = vi.fn();
    root.addEventListener("pg:tabs:change", changed);

    tabs.select(1);
    tabs.select(1); // already selected
    expect(changed).toHaveBeenCalledOnce();
  });

  it("ignores a disabled tab", () => {
    document.getElementById("a-t2")!.setAttribute("disabled", "");
    const tabs = attach();
    document.getElementById("a-t2")!.click();
    expect(tabs.selected?.id).toBe("a-t1");
  });
});

describe("keyboard", () => {
  it("moves with arrows and wraps at both ends", () => {
    const tabs = attach();
    const t1 = document.getElementById("a-t1")!;
    t1.focus();

    key(t1, "ArrowRight");
    expect(tabs.selected?.id).toBe("a-t2");

    key(document.activeElement!, "ArrowRight");
    expect(tabs.selected?.id).toBe("a-t3");

    key(document.activeElement!, "ArrowRight");
    expect(tabs.selected?.id).toBe("a-t1");

    key(document.activeElement!, "ArrowLeft");
    expect(tabs.selected?.id).toBe("a-t3");
  });

  it("jumps to the ends with Home and End", () => {
    const tabs = attach();
    document.getElementById("a-t1")!.focus();

    key(document.activeElement!, "End");
    expect(tabs.selected?.id).toBe("a-t3");

    key(document.activeElement!, "Home");
    expect(tabs.selected?.id).toBe("a-t1");
  });

  it("uses up and down when the tablist is vertical", () => {
    document.body.innerHTML = markup("v-", 3, "vertical");
    const tabs = attach(document.getElementById("v-root")!);
    document.getElementById("v-t1")!.focus();

    key(document.activeElement!, "ArrowDown");
    expect(tabs.selected?.id).toBe("v-t2");
  });

  it("in manual mode moves focus without selecting until Enter", () => {
    const tabs = attach(root, { activation: "manual" });
    document.getElementById("a-t1")!.focus();

    key(document.activeElement!, "ArrowRight");
    expect(document.activeElement!.id).toBe("a-t2");
    expect(tabs.selected?.id).toBe("a-t1");

    key(document.activeElement!, "Enter");
    expect(tabs.selected?.id).toBe("a-t2");
  });

  it("skips disabled tabs when arrowing", () => {
    document.getElementById("a-t2")!.setAttribute("disabled", "");
    const tabs = attach();
    document.getElementById("a-t1")!.focus();

    key(document.activeElement!, "ArrowRight");
    expect(tabs.selected?.id).toBe("a-t3");
  });
});

describe("nesting", () => {
  it("an outer instance does not claim the inner tablist's tabs", () => {
    document.body.innerHTML = markup("out-", 2);
    const outerPanel = document.getElementById("out-p1")!;
    outerPanel.innerHTML = markup("in-", 2);

    const outer = attach(document.getElementById("out-root")!);
    const inner = attach(document.getElementById("in-root")!);

    expect(outer.tabs.map((t) => t.id)).toEqual(["out-t1", "out-t2"]);
    expect(inner.tabs.map((t) => t.id)).toEqual(["in-t1", "in-t2"]);

    // Driving the inner set leaves the outer selection alone.
    inner.select(1);
    expect(inner.selected?.id).toBe("in-t2");
    expect(outer.selected?.id).toBe("out-t1");
  });
});

describe("detach", () => {
  it("stops responding to clicks and keys", () => {
    const tabs = attach();
    tabs.detach();

    document.getElementById("a-t2")!.click();
    expect(document.getElementById("a-t2")!.getAttribute("aria-selected")).toBe("false");
  });
});
