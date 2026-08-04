import { describe, it, expect, beforeEach } from "vitest";
import { computePosition } from "./position.js";

const VIEWPORT = { width: 1000, height: 800 };

/** A stand-in element with a rect we control. */
function elementAt(rect: { x: number; y: number; width: number; height: number }) {
  const el = document.createElement("div");
  el.getBoundingClientRect = () =>
    ({
      x: rect.x,
      y: rect.y,
      left: rect.x,
      top: rect.y,
      width: rect.width,
      height: rect.height,
      right: rect.x + rect.width,
      bottom: rect.y + rect.height,
      toJSON: () => ({}),
    }) as DOMRect;
  return el;
}

beforeEach(() => {
  for (const [prop, value] of [
    ["clientWidth", VIEWPORT.width],
    ["clientHeight", VIEWPORT.height],
  ] as const) {
    Object.defineProperty(document.documentElement, prop, {
      value,
      configurable: true,
    });
  }
});

/** A 100x40 trigger in the middle of the viewport, and a 200x100 panel. */
const centreTrigger = () => elementAt({ x: 450, y: 380, width: 100, height: 40 });
const panel = () => elementAt({ x: 0, y: 0, width: 200, height: 100 });

describe("placement", () => {
  it("centres below the reference by default", () => {
    const result = computePosition(centreTrigger(), panel(), { offset: 8 });
    expect(result.placement).toBe("bottom");
    // trigger bottom 420 + offset 8
    expect(result.y).toBe(428);
    // trigger centre 500, minus half the panel width
    expect(result.x).toBe(400);
  });

  it("places above when asked", () => {
    const result = computePosition(centreTrigger(), panel(), { placement: "top", offset: 8 });
    expect(result.placement).toBe("top");
    // trigger top 380 - panel height 100 - offset 8
    expect(result.y).toBe(272);
  });

  it("aligns to the start and end edges", () => {
    const start = computePosition(centreTrigger(), panel(), { placement: "bottom-start" });
    expect(start.x).toBe(450);

    const end = computePosition(centreTrigger(), panel(), { placement: "bottom-end" });
    expect(end.x).toBe(350); // reference right 550 - panel width 200
  });

  it("adds the arrow size to the gap so the arrow does not overlap", () => {
    const plain = computePosition(centreTrigger(), panel(), { offset: 8 });
    const withArrow = computePosition(centreTrigger(), panel(), { offset: 8, arrowSize: 6 });
    expect(withArrow.y - plain.y).toBe(6);
  });
});

describe("flip", () => {
  it("flips to the top when there is no room below", () => {
    const nearBottom = elementAt({ x: 450, y: 760, width: 100, height: 30 });
    const result = computePosition(nearBottom, panel(), { placement: "bottom", offset: 8 });
    expect(result.placement).toBe("top");
    expect(result.y).toBe(652); // 760 - 100 - 8
  });

  it("flips to the bottom when there is no room above", () => {
    const nearTop = elementAt({ x: 450, y: 10, width: 100, height: 30 });
    const result = computePosition(nearTop, panel(), { placement: "top", offset: 8 });
    expect(result.placement).toBe("bottom");
  });

  it("flips left to right", () => {
    const nearLeft = elementAt({ x: 10, y: 380, width: 60, height: 40 });
    const result = computePosition(nearLeft, panel(), { placement: "left", offset: 8 });
    expect(result.placement).toBe("right");
  });

  it("settles on one side when the panel is larger than the viewport", () => {
    // Neither side fits, so it picks whichever overflows less — the important
    // property is that the choice is stable, or the panel would flap between
    // sides on every scroll frame.
    const tall = elementAt({ x: 0, y: 0, width: 200, height: 900 });
    const trigger = elementAt({ x: 450, y: 400, width: 100, height: 40 });

    const first = computePosition(trigger, tall, { placement: "bottom" });
    const second = computePosition(trigger, tall, { placement: first.placement });
    const third = computePosition(trigger, tall, { placement: second.placement });

    expect(second.placement).toBe(first.placement);
    expect(third.placement).toBe(first.placement);
    expect(second.y).toBe(first.y);
  });

  it("does not flip when disabled", () => {
    const nearBottom = elementAt({ x: 450, y: 760, width: 100, height: 30 });
    const result = computePosition(nearBottom, panel(), { placement: "bottom", flip: false });
    expect(result.placement).toBe("bottom");
  });

  it("preserves the alignment through a flip", () => {
    const nearBottom = elementAt({ x: 450, y: 760, width: 100, height: 30 });
    const result = computePosition(nearBottom, panel(), { placement: "bottom-start" });
    expect(result.placement).toBe("top-start");
  });
});

describe("shift", () => {
  it("pulls a panel back inside the left edge", () => {
    const nearLeft = elementAt({ x: 5, y: 380, width: 40, height: 40 });
    const result = computePosition(nearLeft, panel(), { placement: "bottom", padding: 8 });
    expect(result.x).toBe(8);
  });

  it("pulls a panel back inside the right edge", () => {
    const nearRight = elementAt({ x: 960, y: 380, width: 40, height: 40 });
    const result = computePosition(nearRight, panel(), { placement: "bottom", padding: 8 });
    expect(result.x).toBe(VIEWPORT.width - 200 - 8);
  });

  it("does not shift when disabled", () => {
    const nearLeft = elementAt({ x: 5, y: 380, width: 40, height: 40 });
    const result = computePosition(nearLeft, panel(), { placement: "bottom", shift: false });
    expect(result.x).toBeLessThan(0);
  });
});

describe("arrow", () => {
  it("points at the reference centre", () => {
    const result = computePosition(centreTrigger(), panel(), {
      placement: "bottom",
      arrowSize: 6,
    });
    // Panel spans 400..600, reference centre is 500 — half way across.
    expect(result.arrow).toBe(100);
  });

  it("still points at the reference after the panel has been shifted", () => {
    const nearLeft = elementAt({ x: 5, y: 380, width: 40, height: 40 });
    const result = computePosition(nearLeft, panel(), {
      placement: "bottom",
      padding: 8,
      arrowSize: 6,
    });
    // Panel was pushed to x=8; the trigger centre is 25, so the arrow sits at 17.
    expect(result.arrow).toBe(17);
  });

  it("stays inside the panel so it cannot escape a rounded corner", () => {
    const farLeft = elementAt({ x: 0, y: 380, width: 4, height: 40 });
    const result = computePosition(farLeft, panel(), {
      placement: "bottom",
      padding: 8,
      arrowSize: 6,
    });
    expect(result.arrow).toBeGreaterThanOrEqual(6);
    expect(result.arrow).toBeLessThanOrEqual(200 - 6);
  });

  it("is zero when no arrow is requested", () => {
    expect(computePosition(centreTrigger(), panel(), {}).arrow).toBe(0);
  });
});

describe("measuring the floating element", () => {
  /**
   * Regression: these elements animate in with a scale, and
   * getBoundingClientRect reports the SCALED box. Positioning from that put an
   * end-aligned menu several pixels off its trigger until the animation
   * finished. Layout size must win over the visual rect.
   */
  function scaledPanel(layout: { width: number; height: number }, scale: number) {
    const el = elementAt({
      x: 0,
      y: 0,
      width: layout.width * scale,
      height: layout.height * scale,
    });
    Object.defineProperty(el, "offsetWidth", { value: layout.width, configurable: true });
    Object.defineProperty(el, "offsetHeight", { value: layout.height, configurable: true });
    return el;
  }

  it("aligns to the trailing edge using layout size, not the scaled rect", () => {
    const trigger = centreTrigger(); // x 450, width 100 -> right edge 550
    const floating = scaledPanel({ width: 200, height: 100 }, 0.97);

    const result = computePosition(trigger, floating, { placement: "bottom-end" });

    // right edge (550) minus the true width (200), not the scaled 194.
    expect(result.x).toBe(350);
  });

  it("centres using layout size", () => {
    const trigger = centreTrigger(); // centre x = 500
    const floating = scaledPanel({ width: 200, height: 100 }, 0.9);

    const result = computePosition(trigger, floating, { placement: "bottom" });

    expect(result.x).toBe(400); // 500 - 200/2
  });

  it("falls back to the rect when layout size is unavailable", () => {
    const trigger = centreTrigger();
    const floating = panel(); // no offsetWidth/offsetHeight defined -> 0
    const result = computePosition(trigger, floating, { placement: "bottom-end" });
    expect(result.x).toBe(350); // 550 - 200
  });
});
