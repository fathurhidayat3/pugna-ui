import { describe, it, expect } from "vitest";
import { rulesDeclaring, type Rule } from "./support/css-rules.js";

/**
 * A page can be dark without saying so.
 *
 * The token layer flips on `prefers-color-scheme` as well as on
 * `data-pg-scheme`, so a page that never sets the attribute still renders dark
 * on a dark OS — which is the common case, since the attribute exists for
 * pinning a scheme rather than for having one.
 *
 * A component that answers only the attribute is therefore correct in the
 * minority case and wrong in the majority one, and wrong invisibly: the page is
 * dark, the component is styled, nothing is missing. Only the one treatment
 * that exists BECAUSE the surface is dark quietly does not run. The skeleton
 * kept sweeping 55% white across a dark panel, which is the exact brightness
 * its own rule was written to avoid, and the tooltip kept a surface darker than
 * the panel it floats over instead of lighter.
 *
 * The properties below are the ones whose whole purpose is to react to a dark
 * surface. A component that merely reads semantic tokens needs nothing here —
 * those already flip.
 */
const REACTS_TO_DARK = [
  { property: "--pg-skeleton-sheen", component: "skeleton" },
  { property: "--pg-tooltip-bg", component: "tooltip" },
];

const OS_DARK = "@media (prefers-color-scheme: dark)";

const inOsDark = (rule: Rule): boolean => rule.context.some((at) => at === OS_DARK);

/** Does this selector need a `[data-pg-scheme=dark]` ancestor to match? */
const needsTheAttribute = (selector: string): boolean =>
  selector
    .split(",")
    .every((compound) => compound.includes("[data-pg-scheme=dark]"));

describe("dark scheme from the OS", () => {
  it("flips the semantic tokens on the media query, not only the attribute", () => {
    // Anti-vacuity. Everything below is only a defect BECAUSE the page really
    // does go dark without the attribute; if that ever stopped being true, the
    // component rules would be answering a case that no longer exists.
    const rules = rulesDeclaring("--pg-surface-default");
    expect(rules.some((rule) => inOsDark(rule) && !needsTheAttribute(rule.selector))).toBe(
      true
    );
  });

  for (const { property, component } of REACTS_TO_DARK) {
    it(`applies the ${component}'s dark treatment without a scheme attribute`, () => {
      const rules = rulesDeclaring(property);
      expect(rules.length, `nothing declares ${property}`).toBeGreaterThan(0);

      expect(
        rules.some((rule) => inOsDark(rule) && !needsTheAttribute(rule.selector)),
        `${property} is only ever set under [data-pg-scheme="dark"]. On a dark OS ` +
          `with no attribute the page is dark and this treatment never runs.`
      ).toBe(true);
    });

    it(`leaves a subtree pinned to light out of the ${component}'s dark treatment`, () => {
      // Without the guard the media rule would drag a deliberately light
      // subtree dark, which is the failure the token layer already avoids with
      // `:not([data-pg-scheme="light"])`.
      const media = rulesDeclaring(property).filter(
        (rule) => inOsDark(rule) && !needsTheAttribute(rule.selector)
      );

      expect(media.length).toBeGreaterThan(0);
      for (const rule of media) {
        expect(
          rule.selector,
          `${rule.selector} matches inside [data-pg-scheme="light"] on a dark OS.`
        ).toMatch(/:not\([^)]*\[data-pg-scheme=light\][^)]*\)/);
      }
    });
  }
});
