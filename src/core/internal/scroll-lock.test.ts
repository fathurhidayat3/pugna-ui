import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { lockScroll, unlockScroll } from "./scroll-lock.js";

/**
 * The lock hides the page's overflow. Whether that costs the page the
 * scrollbar's width — and so whether the body needs padding to stand still —
 * depends on the page, not on the scrollbar:
 *
 * - With a stable scrollbar gutter (the base reset asks for one) the gutter
 *   outlives the lock and the content box never moves. Padding it by the
 *   scrollbar's width would shift the page 15px on the way IN.
 * - Without one, hiding the overflow really does hand back ~15px, and without
 *   the padding the page jumps sideways.
 * - On an overlay-scrollbar platform there is nothing to reclaim.
 *
 * So the lock measures what actually happened to the content instead of
 * measuring the scrollbar. There is no layout in this environment, so the
 * measurement is what these tests stub: `offsetWidth` answers differently
 * depending on whether the overflow is hidden, which is exactly the signal.
 */
function stubContentWidth({ unlocked, locked }: { unlocked: number; locked: number }): void {
  Object.defineProperty(document.body, "offsetWidth", {
    configurable: true,
    get: () => (document.body.style.overflow === "hidden" ? locked : unlocked),
  });
}

beforeEach(() => {
  document.body.style.overflow = "";
  document.body.style.paddingInlineEnd = "";
});

afterEach(() => {
  // The count lives at module scope, so a test that locks without unlocking
  // leaks into the next one.
  for (let i = 0; i < 5; i++) unlockScroll();
  Reflect.deleteProperty(document.body, "offsetWidth");
  document.body.style.overflow = "";
  document.body.style.paddingInlineEnd = "";
});

describe("scroll lock", () => {
  it("hides the page overflow and restores it", () => {
    stubContentWidth({ unlocked: 1011, locked: 1011 });

    lockScroll();
    expect(document.body.style.overflow).toBe("hidden");

    unlockScroll();
    expect(document.body.style.overflow).toBe("");
  });

  it("adds no padding when the content does not move", () => {
    // A stable gutter, or an overlay-scrollbar platform: locking costs nothing.
    stubContentWidth({ unlocked: 1011, locked: 1011 });

    lockScroll();
    expect(
      document.body.style.paddingInlineEnd,
      "Compensating here shifts a page that was never going to move."
    ).toBe("");

    unlockScroll();
    expect(document.body.style.paddingInlineEnd).toBe("");
  });

  it("compensates when hiding the overflow really does reclaim the scrollbar", () => {
    // A consumer who overrode the gutter. Now the page would jump without it.
    stubContentWidth({ unlocked: 1011, locked: 1026 });

    lockScroll();
    expect(document.body.style.paddingInlineEnd).toBe("15px");

    unlockScroll();
    expect(document.body.style.paddingInlineEnd).toBe("");
  });

  it("never pads a negative measurement", () => {
    stubContentWidth({ unlocked: 1026, locked: 1011 });

    lockScroll();
    expect(document.body.style.paddingInlineEnd).toBe("");

    unlockScroll();
  });

  it("measures and compensates once for stacked locks", () => {
    stubContentWidth({ unlocked: 1011, locked: 1026 });

    lockScroll();
    lockScroll();
    expect(document.body.style.paddingInlineEnd).toBe("15px");

    // The inner dialog closing must not unlock the page underneath it.
    unlockScroll();
    expect(document.body.style.overflow).toBe("hidden");
    expect(document.body.style.paddingInlineEnd).toBe("15px");

    unlockScroll();
    expect(document.body.style.overflow).toBe("");
    expect(document.body.style.paddingInlineEnd).toBe("");
  });

  it("restores whatever the page had before, not a default", () => {
    stubContentWidth({ unlocked: 1011, locked: 1026 });
    document.body.style.overflow = "auto";
    document.body.style.paddingInlineEnd = "8px";

    lockScroll();
    unlockScroll();

    expect(document.body.style.overflow).toBe("auto");
    expect(document.body.style.paddingInlineEnd).toBe("8px");
  });

  it("is inert when unlocked more often than it was locked", () => {
    stubContentWidth({ unlocked: 1011, locked: 1026 });

    lockScroll();
    unlockScroll();
    unlockScroll();
    document.body.style.overflow = "hidden";
    unlockScroll();

    // A stray unlock must not reach in and undo a lock it never took.
    expect(document.body.style.overflow).toBe("hidden");
  });
});
