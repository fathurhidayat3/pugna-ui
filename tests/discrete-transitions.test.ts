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
 * Guards a trap specific to components that transition `display` with
 * `allow-discrete` — modal today, drawer and popover later.
 *
 * `display` is held at its open value until the exit transition finishes. Any
 * OTHER layout property declared only in the open state is not transitioned, so
 * it reverts on the very first frame of the exit while the element is still
 * laid out and visible. The element then relaid out mid-animation.
 *
 * This actually shipped: `.pg-modal[open]` carried `flex-direction: column`
 * alongside `display: flex`. On close the direction snapped back to `row`, the
 * header/body/footer relaid out side by side, and the dialog jumped from 244px
 * to 572px on its way out.
 *
 * Properties that describe layout must live in the base rule, where they are
 * inert until `display` makes them apply.
 */

/** Layout properties that are not interpolable and so must not be state-only. */
const NON_ANIMATABLE_LAYOUT = [
  "flex-direction",
  "flex-wrap",
  "grid-auto-flow",
  "position",
  "float",
  "writing-mode",
  "flex-flow",
];

/**
 * Rules whose selector targets the open state of a component that transitions
 * display discretely — `<dialog open>`, and popovers in either the native or
 * the fallback form.
 */
const OPEN_STATE = /\[open\]|:popover-open|\[data-pg-open\]/;

function openStateRules(source: string): { selector: string; body: string }[] {
  const found: { selector: string; body: string }[] = [];
  const pattern = /([^{}]+)\{([^{}]*)\}/g;
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(source))) {
    const selector = match[1]!.trim();
    // @starting-style and other at-rules describe the pre-open frame or wrap
    // other rules; neither is the open state itself.
    if (selector.startsWith("@") || selector.includes("@")) continue;
    if (!OPEN_STATE.test(selector)) continue;
    found.push({ selector, body: match[2]! });
  }
  return found;
}

describe("discrete display transitions", () => {
  it("finds the open-state rules it is meant to be checking", () => {
    const rules = openStateRules(css);
    expect(rules.length).toBeGreaterThan(0);
    // Both families must actually be reached, or the guard passes vacuously.
    expect(rules.some((r) => r.selector.includes(".pg-modal"))).toBe(true);
    expect(rules.some((r) => r.selector.includes(":popover-open"))).toBe(true);
  });

  it("declares no non-animatable layout property in an [open] rule", () => {
    const offenders: string[] = [];

    for (const { selector, body } of openStateRules(css)) {
      for (const property of NON_ANIMATABLE_LAYOUT) {
        // Match the property at the start of a declaration only, so that
        // `flex-direction` does not also trip on `flex-flow` or a shorthand.
        const declared = new RegExp(`(^|;|\\{)\\s*${property}\\s*:`).test(body);
        if (declared) {
          offenders.push(`${selector} declares ${property}`);
        }
      }
    }

    expect(
      offenders,
      "Move these to the base rule — they revert on the first frame of the " +
        "exit transition while display is still held open, relaying out the " +
        "element mid-animation."
    ).toEqual([]);
  });

  it("keeps the modal's flex-direction in the base rule", () => {
    // The specific regression: base rule declares it, open rule does not.
    const base = /\.pg-modal\s*\{([^{}]*)\}/.exec(css);
    expect(base?.[1]).toMatch(/flex-direction:\s*column/);

    const open = openStateRules(css).find((r) => r.selector === ".pg-modal[open]");
    expect(open?.body).toMatch(/display:\s*flex/);
    expect(open?.body).not.toMatch(/flex-direction/);
  });
});
