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
 * The stable scrollbar gutter is not cosmetic — a behavior depends on it.
 *
 * `lockScroll()` hides the page's overflow while an overlay is open. Without a
 * reserved gutter that hands the scrollbar's ~15px back to the page, and the
 * page takes it the instant the dialog closes — mid-exit, while the dialog is
 * still visible and still centring itself against a viewport that just changed
 * width. Measured before the gutter existed: the dialog slid from x=265 to
 * x=257 on its way out, with the page lurching 15px behind it.
 *
 * The lock compensates with body padding when it measures a real change, so
 * removing this line does not strand anything — it just puts the movement back
 * on the way in instead of the way out. Neither is right. Holding the gutter is
 * what makes both directions cost nothing.
 * → `src/core/internal/scroll-lock.test.ts`
 */

/** The body of the first `html` rule inside the base layer. */
function htmlRule(): string {
  const match = /(^|\})\s*html\s*\{([^{}]*)\}/m.exec(css);
  expect(match, "no `html` rule found in the compiled stylesheet").not.toBeNull();
  return match![2]!;
}

describe("page geometry", () => {
  it("reserves the scrollbar gutter", () => {
    expect(
      htmlRule(),
      "Without this, locking and unlocking page scroll changes the layout " +
        "width, and an overlay animates out against a viewport that is moving."
    ).toMatch(/scrollbar-gutter:\s*stable/);
  });

  it("keeps it in the base layer, so a consumer can override it", () => {
    // An opinionated line in a reset is only acceptable while it stays
    // overridable without !important.
    const layer = /@layer pugna\.base\s*\{([\s\S]*?)\n\}/.exec(css);
    expect(layer, "base layer not found").not.toBeNull();
    expect(layer![1]).toMatch(/scrollbar-gutter:\s*stable/);
  });
});
