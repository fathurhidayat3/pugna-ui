import { describe, it, expect } from "vitest";
import * as sass from "sass";
import { readFileSync, readdirSync } from "node:fs";
import { resolve, dirname, relative, extname } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");

const css = sass.compile(resolve(ROOT, "src/styles/index.scss"), {
  loadPaths: [resolve(ROOT, "src/styles")],
  style: "expanded",
  sourceMap: false,
}).css;

/**
 * Every `var(--pg-*)` written outside the stylesheet must name a token that
 * exists.
 *
 * A misspelled custom property does not fall back and does not warn. The
 * declaration containing it is invalid at computed-value time, so the property
 * takes its inherited or initial value instead — `gap: var(--pg-space-9)`
 * silently becomes no gap at all.
 *
 * That shipped on the landing page. The spacing scale skips numbers (1-6, 8,
 * 10, 12, 16, 20, 24), `--pg-space-7` and `--pg-space-9` look entirely
 * plausible, and the result was a hero with zero gap and sections whose
 * headings sat flush against their content. It read as a design problem rather
 * than a typo, which is why it needs a machine to catch it.
 */

/** `--pg-*` custom properties the compiled stylesheet actually declares. */
const declared = new Set(
  [...css.matchAll(/(--pg-[a-z0-9-]+)\s*:/g)].map((m) => m[1]!)
);

const CONSUMES_TOKENS = new Set([".html", ".css", ".js"]);

function walk(dir: string): string[] {
  const found: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = resolve(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === "node_modules" || entry.name === "fonts") continue;
      found.push(...walk(full));
    } else if (CONSUMES_TOKENS.has(extname(entry.name))) {
      found.push(full);
    }
  }
  return found;
}

/**
 * Files that consume tokens but are not compiled as part of the stylesheet —
 * the landing page and the documentation site. Sass would have failed loudly on
 * a bad reference; these are plain files nobody validates.
 */
function consumerFiles(): string[] {
  return [
    ...readdirSync(ROOT, { withFileTypes: true })
      .filter((e) => e.isFile() && extname(e.name) === ".html")
      .map((e) => resolve(ROOT, e.name)),
    ...walk(resolve(ROOT, "preview")),
  ];
}

interface BadReference {
  file: string;
  token: string;
}

/**
 * A complete reference only: the token name must be followed by the closing
 * paren or a fallback comma.
 *
 * The Tokens page builds names at runtime — `var(--pg-space-${step})` — and a
 * looser pattern reads that as a reference to `--pg-space-`, which is
 * undefined by construction. Requiring the terminator skips those rather than
 * reporting four permanent false failures, which is how a guard gets muted.
 */
const REFERENCE = /var\(\s*(--pg-[a-z0-9-]+)\s*[),]/g;

function undefinedReferences(): BadReference[] {
  const found: BadReference[] = [];
  for (const file of consumerFiles()) {
    const source = readFileSync(file, "utf8");
    for (const match of source.matchAll(REFERENCE)) {
      const token = match[1]!;
      if (!declared.has(token)) {
        found.push({ file: relative(ROOT, file).replace(/\\/g, "/"), token });
      }
    }
  }
  return found;
}

describe("token references", () => {
  it("finds the token declarations it checks against", () => {
    // Anti-vacuity: an empty `declared` set would make every reference look
    // undefined, and a broken regex would make every reference look fine.
    expect(declared.size).toBeGreaterThan(100);
    expect(declared.has("--pg-space-4")).toBe(true);
    expect(declared.has("--pg-space-9")).toBe(false);
  });

  it("reads files that actually reference tokens", () => {
    const files = consumerFiles();
    expect(files.length).toBeGreaterThan(0);

    const referencing = files.filter((f) =>
      /var\(\s*--pg-/.test(readFileSync(f, "utf8"))
    );
    expect(referencing.length).toBeGreaterThan(0);
  });

  it("references no token the stylesheet does not declare", () => {
    const bad = undefinedReferences();
    const report = [...new Set(bad.map((b) => `${b.file}: ${b.token}`))];

    expect(
      report,
      "A var() naming a token that does not exist makes the whole declaration " +
        "invalid — the value silently becomes inherited or initial rather than " +
        "falling back. Check the scale: it skips numbers."
    ).toEqual([]);
  });
});
