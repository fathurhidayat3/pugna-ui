import { describe, it, expect } from "vitest";
import { rulesDeclaring, selectorsDeclaring } from "./support/css-rules.js";

/**
 * A Theme set on any element must repaint that subtree.
 *
 * This shipped broken, and the failure was invisible from the stylesheet. The
 * generated ramps declare PRIMITIVES under `[data-pg-theme="candy"]`, so a
 * subtree really did receive candy's `--pg-primary-700` — everything looked
 * wired up. But components read only the semantic tier, and the semantic tier
 * was declared at `:root` alone, where its `var()` substituted against the
 * ROOT's primitives and inherited a finished colour. The subtree's ramp was
 * overridden and then never read.
 *
 * The rule underneath is the one that also made density a no-op: a custom
 * property's `var()` resolves on the element that DECLARES it. So the test is
 * not "is a theme selector present" — it was — but "does the semantic tier get
 * re-declared where a theme can be set".
 */

/**
 * Does any compound in this selector list match an element carrying ONLY
 * `data-pg-theme` — no scheme attribute of its own, no themed ancestor?
 *
 * Substring-searching the whole stylesheet for `[data-pg-theme]` is what a
 * first version of this test did, and it passed with the fix removed: the
 * scheme rules mention the attribute too, so something always matched. The
 * question is narrower than "is it mentioned" — it is whether the plain,
 * unconditional case is covered.
 */
function coversBareThemedElement(selector: string): boolean {
  return selector.split(",").some((compound) => {
    const part = compound.trim();
    if (part.includes(" ") || part.includes(">")) return false; // needs an ancestor
    if (!part.startsWith("[data-pg-theme]")) return false;
    // A :not() guarding against a pinned scheme still covers the bare element.
    return /^\[data-pg-theme\](:not\(\[data-pg-scheme=(dark|light)\]\))?$/.test(part);
  });
}

/** A semantic token every component depends on, and a primitive behind it. */
const SEMANTIC = "--pg-surface-default";
const PRIMITIVE = "--pg-primary-700";

describe("subtree theming", () => {
  it("declares the theme ramps as primitives, per theme", () => {
    // Anti-vacuity: if the ramps stopped being per-theme selectors, the checks
    // below would be guarding a mechanism that no longer exists.
    const rampSelectors = selectorsDeclaring(PRIMITIVE);
    expect(rampSelectors.some((s) => s.includes('[data-pg-theme=candy]'))).toBe(true);
  });

  it("re-declares the semantic tier for a themed element unconditionally", () => {
    const rules = rulesDeclaring(SEMANTIC);
    expect(rules.length).toBeGreaterThan(0);

    // Unconditionally: outside any @media, so it holds regardless of the OS
    // preference. A themed subtree on a plain light page is the base case, and
    // it is the one that was broken.
    const unconditional = rules.filter(
      (r) => !r.context.some((at) => at.startsWith("@media"))
    );

    expect(
      unconditional.some((r) => coversBareThemedElement(r.selector)),
      "Semantic tokens are declared only at :root, so a var() in them resolves " +
        "against the root's primitives and inherits a finished value. Setting " +
        "data-pg-theme on a subtree overrides ramps that nothing then reads."
    ).toBe(true);
  });

  it("carries a pinned scheme down into a themed subtree", () => {
    const selectors = selectorsDeclaring(SEMANTIC);

    // Without the descendant forms, a themed subtree inside a pinned scheme
    // matches the bare [data-pg-theme] rule and resets itself to light.
    for (const scheme of ["dark", "light"]) {
      expect(
        selectors.some((s) =>
          s.includes(`[data-pg-scheme=${scheme}] [data-pg-theme]`)
        ),
        `A themed subtree inside [data-pg-scheme=${scheme}] must keep that scheme.`
      ).toBe(true);
    }
  });

  it("lets a themed subtree opt back out to its own scheme", () => {
    // The descendant rules exclude elements that pin the opposite scheme, so
    // nesting stays composable rather than the outer scheme winning forever.
    const selectors = selectorsDeclaring(SEMANTIC);
    expect(
      selectors.some((s) => /\[data-pg-theme\]:not\(\[data-pg-scheme=(dark|light)\]\)/.test(s))
    ).toBe(true);
  });
});
