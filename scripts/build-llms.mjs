/**
 * Builds `llms-full.txt` — the complete class reference, for an agent writing
 * Pugna markup in someone else's codebase.
 *
 * Two audiences read this repository and only one was served. `AGENTS.md` is
 * for an agent working ON Pugna. An agent building WITH it had the rendered
 * documentation site and nothing else: ten HTML pages to fetch and strip before
 * it could answer "what is the class for a subtle danger button".
 *
 * Generated from the documentation rather than written beside it, because the
 * docs already carry a guarantee this file inherits: `docs-snippets.test.ts`
 * fails the build unless every documented variant has copyable markup. So the
 * corpus is complete by construction, and it cannot drift from the components
 * it describes — the failure mode of every hand-maintained API reference.
 *
 * Prose is summarised to its first sentence. An agent needs the markup and the
 * one line saying what the thing is for; the reasoning behind a component is
 * what the docs site itself is for, and reproducing it here would double the
 * file to answer questions nobody asks it.
 */

import { readdirSync, readFileSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { writeWithRetry } from "./write-with-retry.mjs";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const DOCS = resolve(ROOT, "preview");

const ENTITIES = {
  "&lt;": "<",
  "&gt;": ">",
  "&amp;": "&",
  "&quot;": '"',
  "&#39;": "'",
  "&mdash;": "—",
  "&middot;": "·",
  "&times;": "×",
  "&nbsp;": " ",
  "&hellip;": "…",
  "&#8230;": "…",
};

const decode = (value) =>
  value.replace(
    /&(?:lt|gt|amp|quot|#39|mdash|middot|times|nbsp|hellip|#8230);/g,
    (entity) => ENTITIES[entity] ?? entity
  );

/** Tags stripped, entities resolved, whitespace collapsed. */
const text = (html) => decode(html.replace(/<[^>]*>/g, "")).replace(/\s+/g, " ").trim();

/**
 * A documentation page loads the docs chrome; a Pattern deliberately does not.
 * The same structural test the snippet guard uses, for the same reason: it
 * stays true as pages are added, where a filename list would not.
 */
const isDocumentation = (name) =>
  readFileSync(resolve(DOCS, name), "utf8").includes("_docs.css");

/**
 * The first sentence of the component's own introduction.
 *
 * Bounded at the first `<h3>`, because prose after one belongs to that variant
 * rather than to the component. Unbounded, the button was summarised as "Four
 * levels of emphasis" — true of its variants, and no answer at all to what a
 * button is. A section that opens straight into a variant gets no summary,
 * which is better than a confident wrong one.
 */
function summarise(body) {
  const firstVariant = body.search(/<h3[^>]*>/);
  const intro = firstVariant === -1 ? body : body.slice(0, firstVariant);
  const paragraph = /<p>([\s\S]*?)<\/p>/.exec(intro);
  if (!paragraph) return "";
  const sentence = /^.*?[.:](?=\s|$)/.exec(text(paragraph[1]));
  return sentence ? sentence[0] : text(paragraph[1]);
}

/** Every code sample in a block of HTML, in document order. */
function snippets(body) {
  return [...body.matchAll(/<div class="docs-code"[^>]*><code>([\s\S]*?)<\/code><\/div>/g)]
    .map((match) => decode(match[1]).trim())
    .filter(Boolean);
}

/**
 * Splits a section at its `<h3>`s, so each variant is labelled with the name a
 * reader would search for. Content before the first `<h3>` belongs to the
 * component itself.
 */
function subsections(body) {
  const parts = [];
  const heading = /<h3[^>]*>([\s\S]*?)<\/h3>/g;

  let previous = { label: null, at: 0 };
  let match;
  while ((match = heading.exec(body))) {
    parts.push({ ...previous, body: body.slice(previous.at, match.index) });
    previous = { label: text(match[1]), at: match.index };
  }
  parts.push({ ...previous, body: body.slice(previous.at) });

  return parts;
}

function build() {
  const lines = [
    "# Pugna UI — complete class reference",
    "",
    "Generated from the documentation site. Every snippet below is the markup",
    "the documentation itself ships, so it is correct by construction.",
    "",
    "Read llms.txt first: it holds the composition rules that decide which of",
    "these classes combine, which this file does not repeat.",
    "",
  ];

  const files = readdirSync(DOCS)
    .filter((name) => name.endsWith(".html"))
    .filter(isDocumentation)
    .sort();

  let sections = 0;
  let samples = 0;

  for (const file of files) {
    const html = readFileSync(resolve(DOCS, file), "utf8");
    const page = text(/<title>([\s\S]*?)<\/title>/.exec(html)?.[1] ?? file).replace(
      /\s*—\s*Pugna$/,
      ""
    );

    const pattern = /<section class="docs-section" id="([^"]+)"[^>]*>([\s\S]*?)<\/section>/g;
    let section;
    while ((section = pattern.exec(html))) {
      const [, id, body] = section;
      const title = text(/<h2[^>]*>([\s\S]*?)<\/h2>/.exec(body)?.[1] ?? id);

      lines.push(`## ${title}`, "");
      const summary = summarise(body);
      if (summary) lines.push(summary, "");
      lines.push(`Docs: ${file}#${id}`, "");
      sections += 1;

      for (const part of subsections(body)) {
        const code = snippets(part.body);
        if (code.length === 0) continue;

        if (part.label) lines.push(`### ${part.label}`, "");
        for (const sample of code) {
          lines.push("```html", sample, "```", "");
          samples += 1;
        }
      }
    }

    if (page) lines.push("");
  }

  lines.push("## Patterns", "");
  lines.push(
    "Whole screens composed from the components above — copy and rename them",
    "rather than importing them. They are not part of the shipped API.",
    ""
  );
  for (const name of readdirSync(DOCS)
    .filter((file) => file.endsWith(".html"))
    .filter((file) => !isDocumentation(file))
    .sort()) {
    lines.push(`- preview/${name}`);
  }
  lines.push("");

  writeWithRetry(resolve(ROOT, "llms-full.txt"), lines.join("\n"));
  console.log(`LLM reference: ${sections} components, ${samples} samples.`);
}

build();
