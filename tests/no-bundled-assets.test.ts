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
 * Pugna names a Typeface and bundles none — `docs/adr/0004`.
 *
 * The decision is invisible in the code it produces: a stylesheet that ships no
 * font looks exactly like one where somebody forgot to. That is not a
 * hypothetical failure mode, it is how this decision came to be reviewed —
 * `--pg-font-sans` named a family, nothing in the package delivered it, and it
 * read as a bug rather than a choice.
 *
 * So the absence is asserted rather than trusted. Adding an `@font-face`, or a
 * `url()` pointing at anything that has to be fetched, reverses ADR 0004 and
 * should fail here first.
 */

/**
 * Sass keeps `/** *​/` comments in its expanded output, and the token file
 * discusses `@font-face` in prose — the guard has to read declarations, not
 * documentation, or it fires on the comment explaining why there is no font.
 */
function stripComments(source: string): string {
  return source.replace(/\/\*[\s\S]*?\*\//g, "");
}

const declarations = stripComments(css);

/** External references. A data: URI is inlined and fetches nothing. */
function externalUrls(source: string): string[] {
  return [...source.matchAll(/url\(\s*(['"]?)((?!data:)[^'")]+)\1\s*\)/g)].map((m) => m[2]!.trim());
}

describe("bundled assets", () => {
  it("ships no @font-face", () => {
    expect(
      declarations.includes("@font-face"),
      "ADR 0004: the package names a Typeface and delivers none. A Consumer " +
        "loads it, or overrides --pg-font-sans, or renders in the platform sans."
    ).toBe(false);
  });

  it("fetches nothing at render time", () => {
    // Icons are the precedent this rests on: three control glyphs, shipped as
    // data: URI masks so they are painted with a colour token and cost no
    // request. Anything fetchable appearing here is a new asset dependency.
    expect(externalUrls(declarations)).toEqual([]);
  });

  it("still inlines the control glyphs, so the check above is not vacuous", () => {
    expect(declarations).toMatch(/--pg-icon-check:\s*url\("data:image\/svg\+xml/);
  });

  it("names the Typeface the type scale was tuned against", () => {
    const declaration = /--pg-font-sans:\s*([^;]+);/.exec(declarations);
    expect(declaration, "--pg-font-sans not found").not.toBeNull();

    const value = declaration![1]!.replace(/\s+/g, " ").trim();
    // Measured x-height as a share of cap-height: Figtree 0.714, system-ui
    // 0.714. Swapping the named family without retuning --pg-text-* breaks the
    // property that keeps a missing webfont from changing the apparent size.
    expect(value).toBe('"Figtree", ui-sans-serif, system-ui, sans-serif');
  });
});
