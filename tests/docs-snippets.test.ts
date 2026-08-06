import { describe, it, expect } from "vitest";
import { readdirSync, readFileSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const DOCS = resolve(ROOT, "preview");

/**
 * Every documented thing must be copyable.
 *
 * A specimen shows what something looks like; without markup beside it the
 * reader can see the component and still not build it. This started at 20 of 45
 * sections showing a specimen with no snippet — the base component was
 * documented and its variants were not.
 *
 * Two subtleties, both of which produced wrong answers while this was being
 * written and are the reason the checks below are shaped as they are:
 *
 *  - Content headings INSIDE a specimen (`<h3 class="pg-empty__title">`) are
 *    not section landmarks and must be excluded, or a section is split at the
 *    wrong place. Specimen extents are found by matching div depth; a lazy
 *    `[\s\S]*?</div>` regex swallowed entire sections and made this pass
 *    vacuously.
 *  - A snippet may sit before its specimen, so presence within the section is
 *    what counts, not adjacency.
 */

/**
 * Documentation pages only — Patterns are excluded, and the test that follows
 * would otherwise be asking the wrong question of them.
 *
 * A Pattern is a composed example: a whole working screen, not a component
 * with variants to copy. Requiring a snippet beside every heading on one would
 * mean pasting an entire settings page into a code block, which nobody wants
 * to read and nobody would keep in step with the markup above it.
 *
 * The test is structural rather than a filename list, so it stays true as
 * Patterns are added: a documentation page loads the docs chrome, and a
 * Pattern deliberately does not, because it is demonstrating what a real
 * application looks like rather than documenting a component.
 */
const isDocumentationPage = (name: string) =>
  readFileSync(resolve(DOCS, name), "utf8").includes("_docs.css");

const files = readdirSync(DOCS)
  .filter((name) => name.endsWith(".html"))
  .filter(isDocumentationPage)
  .sort();

const strip = (html: string) =>
  html.replace(/<[^>]*>/g, "").replace(/\s+/g, " ").trim();

/** [start, end) of every docs-specimen, by matching div depth. */
function specimenRanges(html: string): [number, number][] {
  const ranges: [number, number][] = [];
  const opener = /<div class="docs-specimen/g;
  let open: RegExpExecArray | null;

  while ((open = opener.exec(html))) {
    let depth = 0;
    const tag = /<div\b|<\/div>/g;
    tag.lastIndex = open.index;
    let t: RegExpExecArray | null;
    while ((t = tag.exec(html))) {
      if (t[0] === "</div>") {
        depth--;
        if (depth === 0) {
          ranges.push([open.index, t.index + "</div>".length]);
          break;
        }
      } else depth++;
    }
  }
  return ranges;
}

interface Section {
  file: string;
  label: string;
  body: string;
}

function sectionsOf(file: string): Section[] {
  const html = readFileSync(resolve(DOCS, file), "utf8");
  const ranges = specimenRanges(html);
  const insideSpecimen = (at: number) => ranges.some(([s, e]) => at > s && at < e);

  const marks: { label: string; at: number }[] = [];
  const heading = /<h([23])([^>]*)>([\s\S]*?)<\/h\1>/g;
  let m: RegExpExecArray | null;
  while ((m = heading.exec(html))) {
    if (insideSpecimen(m.index)) continue;
    /**
     * A heading belonging to a COMPONENT is not a section landmark. Demos live
     * outside specimens too — the dialogs at the foot of a page, the cards in
     * the dashboard pattern — and their titles were being read as new sections,
     * which then reported "Delete project" and "Filters" as undocumented.
     *
     * The distinction is reliable: documentation headings are plain, while a
     * component's own heading always carries its class.
     */
    if (/class="[^"]*\bpg-/.test(m[2]!)) continue;
    marks.push({ label: strip(m[3]!), at: m.index });
  }

  return marks.map((mark, i) => ({
    file,
    label: mark.label,
    body: html.slice(mark.at, i + 1 < marks.length ? marks[i + 1]!.at : html.length),
  }));
}

/**
 * Removes code samples, so escaped markup inside them is not read as a demo.
 *
 * The wrapper may carry attributes — `data-docs-lang` overrides the language
 * the shell infers for the header — so they are matched loosely enough to
 * survive one. Pinning the exact shape meant an attribute silently took a
 * sample out of the escaping check below without failing anything.
 */
const SAMPLE = /<div class="docs-code"[^>]*><code>([\s\S]*?)<\/code><\/div>/g;

const withoutSamples = (body: string) => body.replace(SAMPLE, "");

/**
 * Does this section show a working component?
 *
 * Not every demo is wrapped in `.docs-specimen` — several render the component
 * directly, and an earlier version of this test looked only for the wrapper and
 * so skipped them entirely. The tabs "Pills" variant sat undocumented behind
 * exactly that gap. What actually marks a demo is live Pugna markup: an element
 * carrying a `pg-` class.
 */
const showsDemo = (body: string) => {
  const live = withoutSamples(body);
  return live.includes('class="docs-specimen') || /class="[^"]*\bpg-/.test(live);
};

const allSections = files.flatMap(sectionsOf);
const documented = allSections.filter((s) => showsDemo(s.body));

describe("documentation snippets", () => {
  it("finds sections to check, so a pass cannot be vacuous", () => {
    expect(files.length).toBeGreaterThan(5);
    expect(documented.length).toBeGreaterThan(30);
  });

  it("gives every section that shows a specimen some copyable markup", () => {
    const missing = documented
      .filter((s) => !s.body.includes('class="docs-code"'))
      .map((s) => `${s.file} › ${s.label}`);

    expect(
      missing,
      "These show a component without showing how to build it. Add a " +
        '<div class="docs-code"><code>…</code></div> to each.'
    ).toEqual([]);
  });

  it("escapes markup inside code blocks", () => {
    // An unescaped "<" turns a sample into live DOM: the page renders a real
    // button instead of showing its source.
    const offenders: string[] = [];

    for (const file of files) {
      const html = readFileSync(resolve(DOCS, file), "utf8");
      const blocks = html.matchAll(new RegExp(SAMPLE.source, "g"));
      for (const [, code] of blocks) {
        // Any real tag surviving inside a sample means it was not escaped.
        const tag = /<(?!\/?code\b)[a-z][a-z0-9]*[\s>/]/i.exec(code!);
        if (tag) offenders.push(`${file}: unescaped "${tag[0].trim()}"`);
      }
    }

    expect(offenders).toEqual([]);
  });
});
