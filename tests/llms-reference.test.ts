import { describe, it, expect } from "vitest";
import * as sass from "sass";
import { readFileSync, existsSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");

const css = sass.compile(resolve(ROOT, "src/styles/index.scss"), {
  loadPaths: [resolve(ROOT, "src/styles")],
  style: "expanded",
  sourceMap: false,
}).css;

/**
 * `llms.txt` teaches an agent which classes exist.
 *
 * It is the one document here written for a reader that cannot check. A person
 * who meets `pg-button` in the docs tries it, sees an unstyled button and looks
 * again; a model takes the name on trust and emits it into someone's codebase,
 * where it fails silently — the markup is valid, the class simply does nothing.
 *
 * So the class names in it are asserted against the compiled stylesheet. The
 * generated `llms-full.txt` needs no such guard: it is extracted from the
 * documentation's own snippets, which the snippet test already holds to the
 * components they describe.
 */
const reference = readFileSync(resolve(ROOT, "llms.txt"), "utf8");

/**
 * Every `pg-` class named in prose or markup.
 *
 * Custom properties are excluded by requiring the name not to follow `--`,
 * since `--pg-surface-default` is a token rather than a class and lives in a
 * different namespace.
 */
function classesNamed(source: string): string[] {
  const found = new Set<string>();
  for (const match of source.matchAll(/(?<!-)\bpg-[a-z0-9]+(?:__[a-z0-9-]+)?(?:--[a-z0-9-]+)?/g)) {
    found.add(match[0]);
  }
  return [...found].sort();
}

describe("llms.txt", () => {
  const named = classesNamed(reference);

  it("names enough classes for the check to mean something", () => {
    // Anti-vacuity only. The count is low because the axes are documented as
    // bare suffixes — `--subtle` applies to every component, so spelling it as
    // `pg-btn--subtle` there would teach the wrong shape.
    expect(named.length).toBeGreaterThan(10);
  });

  it("names only classes the stylesheet actually ships", () => {
    const missing = named.filter((name) => !css.includes(`.${name}`));

    expect(
      missing,
      "These are taught to agents as real classes and do not exist. A model " +
        "cannot discover the mistake the way a person would: the markup stays " +
        "valid and the class simply does nothing."
    ).toEqual([]);
  });

  it("ships the generated reference beside it", () => {
    // Written by scripts/build-llms.mjs and committed, like the search index,
    // because the site is served as static files with no build step in front.
    const full = resolve(ROOT, "llms-full.txt");
    expect(existsSync(full), "run `npm run build:llms`").toBe(true);

    const contents = readFileSync(full, "utf8");
    expect(contents).toContain("pg-btn");
    // The pointer in llms.txt promises the full reference covers every
    // component; a truncated generation would still contain the button.
    expect(contents.length).toBeGreaterThan(10_000);
  });
});
