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
 * A surface that flips to the far end of the neutral ramp has to take the text
 * tier with it.
 *
 * The token build verifies the colours themselves — `inverse surface / muted
 * text` and friends — but it reads the ramp, not the stylesheet. It cannot see
 * whether a component actually assigns those values, which is exactly the half
 * that broke: `.pg-card--inverse` painted `background` and `color` and named
 * two children, so a plain paragraph carrying `--pg-text-muted` kept the value
 * mixed for the PAGE and landed at 2.08:1 on the card in the light scheme,
 * 1.70:1 in dark. Both numbers come from the rendered page.
 *
 * So the build owns "are these colours legible" and this owns "does the
 * component hand them over". Neither question is answerable from the other.
 */

/** The declaration block of a single rule, by exact selector. */
function ruleBody(selector: string): string {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\-]/g, "\\$&");
  const match = new RegExp(`(^|\\})\\s*${escaped}\\s*\\{([^{}]*)\\}`, "m").exec(css);
  expect(match, `no rule found for ${selector}`).not.toBeNull();
  return match![2]!;
}

/** Text tiers a nested element can inherit without asking the component. */
const TEXT_TIERS = ["--pg-text-default", "--pg-text-muted", "--pg-text-subtle"];

describe("inverse surface", () => {
  it("remaps every text tier, not just the element's own colour", () => {
    const body = ruleBody(".pg-card--inverse");

    const missing = TEXT_TIERS.filter(
      (token) => !new RegExp(`${token}\\s*:`).test(body)
    );

    expect(
      missing,
      "Painting `color` only reaches the card and whatever it names. Anything " +
        "reading the text tier — a paragraph, a caption, a nested component — " +
        "keeps the value mixed for the page and sits on the wrong background."
    ).toEqual([]);
  });

  it("derives those tiers from the inverse text colour", () => {
    // The specific defect was tiers resolving against the page. Every remapped
    // value must be built from --pg-text-inverse, which is the token that
    // knows which end of the ramp this surface is at.
    const body = ruleBody(".pg-card--inverse");

    for (const token of TEXT_TIERS) {
      const declaration = new RegExp(`${token}\\s*:([^;]+);`).exec(body);
      expect(declaration, `${token} not declared`).not.toBeNull();
      expect(
        declaration![1],
        `${token} must derive from --pg-text-inverse, not a page-surface token`
      ).toContain("--pg-text-inverse");
    }
  });

  it("keeps the surface and its text on opposite ends of the ramp", () => {
    // Vacuity guard: if these two ever named the same tier, the checks above
    // would pass while the card rendered as an ordinary one.
    const light = /--pg-surface-inverse:\s*var\(--pg-neutral-(\d+)\)/.exec(css);
    const text = /--pg-text-inverse:\s*var\(--pg-neutral-(\d+)\)/.exec(css);

    expect(light, "--pg-surface-inverse not found").not.toBeNull();
    expect(text, "--pg-text-inverse not found").not.toBeNull();
    expect(Number(light![1])).not.toBe(Number(text![1]));
  });
});
