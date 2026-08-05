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
 * `--pg-density` must be multiplied in where a token is USED, never baked into
 * the token where it is declared.
 *
 * The reason is a subtlety in the custom-property spec: a custom property's
 * var() references are substituted at computed-value time on the element that
 * DECLARES the property. So
 *
 *   :root { --pg-control-height-md: calc(2.25rem * var(--pg-density)); }
 *
 * resolves --pg-density against :root, and the finished value
 * `calc(2.25rem * 1)` is what inherits. A subtree setting --pg-density could
 * never affect it — density silently did nothing at all, in every component
 * that used a control token.
 */

/** The body of the `:root` rule inside the token layer. */
function rootTokens(): string {
  // Several :root blocks exist; the control tokens live in the one with the
  // space scale, so take every :root body and join them.
  const bodies = [...css.matchAll(/(^|\})\s*:root\s*\{([^{}]*)\}/gm)].map((m) => m[2]!);
  expect(bodies.length).toBeGreaterThan(0);
  return bodies.join("\n");
}

describe("density", () => {
  it("declares the control tokens unscaled", () => {
    const root = rootTokens();
    const declarations = [...root.matchAll(/--pg-control-[a-z-]+\s*:\s*([^;]+);/g)];

    expect(declarations.length).toBeGreaterThan(0);

    const scaled = declarations
      .filter(([, value]) => value!.includes("--pg-density"))
      .map(([whole]) => whole!.trim());

    expect(
      scaled,
      "These bake density into the token at :root, where it resolves against " +
        "the root's own --pg-density and inherits as a finished value. Multiply " +
        "by var(--pg-density) at the point of use instead."
    ).toEqual([]);
  });

  it("still defines --pg-density itself", () => {
    expect(rootTokens()).toMatch(/--pg-density\s*:\s*1\s*;/);
  });

  it("applies density where controls consume the tokens", () => {
    // Button and input must scale, or the tokens being unscaled would just mean
    // density does nothing for a different reason.
    for (const property of ["--pg-btn-height", "--pg-input-height"]) {
      const match = new RegExp(`${property}\\s*:\\s*([^;]+);`).exec(css);
      expect(match, `${property} not found`).not.toBeNull();
      expect(match![1], `${property} must be multiplied by --pg-density`).toContain(
        "--pg-density"
      );
    }
  });

  it("applies density to row padding, where it actually pays off", () => {
    // A few pixels on one control is imperceptible; rows are the point.
    expect(css).toMatch(/padding-block:\s*calc\(var\(--pg-space-3\) \* var\(--pg-density\)\)/);
  });
});
