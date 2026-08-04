import { describe, it, expect } from "vitest";
import * as sass from "sass";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");

const css = sass.compile(resolve(ROOT, "src/styles/index.scss"), {
  loadPaths: [resolve(ROOT, "src/styles")],
  style: "expanded",
  sourceMap: false,
}).css;

/**
 * The UA stylesheet styles `[popover]` quite heavily, and those declarations
 * apply to every element Pugna promotes to a popover:
 *
 *   position: fixed;  inset: 0;  margin: auto;
 *   border: solid;    padding: 0.25em;
 *   overflow: auto;   color: CanvasText;  background-color: Canvas;
 *
 * Every one of them has to be answered deliberately. `overflow` is the one that
 * bites hardest and least visibly: the tooltip draws its arrow on a
 * pseudo-element positioned outside its own box, so `overflow: auto` turned
 * that into scrollable overflow and the tooltip rendered a real scrollbar —
 * with up/down arrow buttons on platforms that draw them — eating 15px of its
 * width and clipping the arrow.
 *
 * Any new floating component must be added to POPOVER_COMPONENTS.
 */

/** Classes that Pugna gives a `popover` attribute at runtime. */
const POPOVER_COMPONENTS = [".pg-menu", ".pg-tooltip"];

/** Declarations the UA sets on [popover] that a component must not inherit by accident. */
const MUST_ANSWER = ["inset", "margin", "overflow", "border", "padding"];

/** The body of the base rule for a class, i.e. `.pg-menu { … }`. */
function baseRule(selector: string): string {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const match = new RegExp(`(^|\\})\\s*${escaped}\\s*\\{([^{}]*)\\}`, "m").exec(css);
  return match?.[2] ?? "";
}

const declares = (body: string, property: string) =>
  new RegExp(`(^|;|\\{)\\s*${property}(-[a-z-]+)?\\s*:`, "m").test(body);

describe("popover UA defaults", () => {
  it.each(POPOVER_COMPONENTS)("%s has a base rule to check", (selector) => {
    expect(baseRule(selector).length).toBeGreaterThan(0);
  });

  it.each(POPOVER_COMPONENTS)("%s answers every inherited UA declaration", (selector) => {
    const body = baseRule(selector);
    const unanswered = MUST_ANSWER.filter((property) => !declares(body, property));

    expect(
      unanswered,
      `${selector} inherits these from the UA's [popover] rule. Set them ` +
        `explicitly — inset:0 stretches it edge to edge, margin:auto fights ` +
        `positioning, and overflow:auto gives it a scrollbar.`
    ).toEqual([]);
  });

  it("does not let the tooltip scroll", () => {
    // Specific regression: the arrow lives outside the box, so any scrolling
    // overflow value produces a scrollbar rather than an overhanging arrow.
    const body = baseRule(".pg-tooltip");
    expect(body).toMatch(/overflow:\s*visible/);
  });

  it("still lets a long menu scroll", () => {
    // The counterpart: a menu SHOULD scroll, and has a max height to scroll within.
    const body = baseRule(".pg-menu");
    expect(body).toMatch(/overflow-y:\s*auto/);
    expect(body).toMatch(/max-block-size/);
  });
});
