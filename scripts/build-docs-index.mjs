/**
 * Builds the documentation search index.
 *
 * Runs over the docs HTML and extracts every page, section, and sub-heading
 * with the anchor that reaches it. Doing this at build time rather than
 * fetching and parsing ten pages in the browser keeps the search instant and
 * costs one small JSON file.
 *
 * Deliberately not a full-text index: for a component library, people search
 * for the name of a thing. Indexing prose as well would mostly add noise, and
 * a real search engine is the answer if that ever stops being true.
 */

import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve, dirname, basename } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const DOCS = resolve(ROOT, "preview");

/** Strips tags and collapses whitespace, so headings with inline markup index cleanly. */
const text = (html) =>
  html
    .replace(/<[^>]*>/g, "")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&")
    .replace(/&mdash;/g, "—")
    .replace(/&nbsp;/g, " ")
    .replace(/\s+/g, " ")
    .trim();

const entries = [];

const files = readdirSync(DOCS)
  .filter((name) => name.endsWith(".html"))
  // app.html is a rendered pattern rather than reference material; it is
  // indexed as a single destination, not carved into sections.
  .sort();

for (const file of files) {
  const html = readFileSync(resolve(DOCS, file), "utf8");

  const title = text(/<title>([\s\S]*?)<\/title>/.exec(html)?.[1] ?? basename(file, ".html"))
    .replace(/\s*—\s*Pugna$/, "");

  const lede = text(/<p class="docs-lede">([\s\S]*?)<\/p>/.exec(html)?.[1] ?? "");

  entries.push({
    kind: "page",
    title,
    href: file,
    context: lede.slice(0, 140),
  });

  // Sections carry the ids the sidebar links to.
  const sectionPattern =
    /<section class="docs-section" id="([^"]+)"[^>]*>([\s\S]*?)<\/section>/g;
  let section;
  while ((section = sectionPattern.exec(html))) {
    const [, id, body] = section;
    const heading = text(/<h2[^>]*>([\s\S]*?)<\/h2>/.exec(body)?.[1] ?? id);

    entries.push({
      kind: "section",
      title: heading,
      href: `${file}#${id}`,
      context: title,
    });

    for (const sub of body.matchAll(/<h3[^>]*>([\s\S]*?)<\/h3>/g)) {
      const label = text(sub[1]);
      if (!label) continue;
      entries.push({
        kind: "heading",
        title: label,
        // h3s have no id of their own; the section anchor is the closest
        // reachable target, which is accurate enough to be useful.
        href: `${file}#${id}`,
        // The first section of a page usually shares the page's name, and
        // "Button › Button" tells a reader nothing.
        context: heading === title ? title : `${title} › ${heading}`,
      });
    }
  }
}

const out = resolve(DOCS, "_search-index.json");
writeFileSync(out, JSON.stringify(entries), "utf8");

const counts = entries.reduce((acc, entry) => {
  acc[entry.kind] = (acc[entry.kind] ?? 0) + 1;
  return acc;
}, {});

console.log(
  `Docs index: ${entries.length} entries ` +
    `(${counts.page ?? 0} pages, ${counts.section ?? 0} sections, ${counts.heading ?? 0} headings) ` +
    `from ${files.length} files.`
);
