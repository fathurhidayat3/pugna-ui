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

/**
 * Where the patterns are readable from.
 *
 * Read from `homepage` rather than written here, because a reference that named
 * the host itself would keep pointing at the old one after a move, and the
 * whole reason this section changed is that it used to name somewhere the
 * reader could not reach.
 */
const SITE = JSON.parse(readFileSync(resolve(ROOT, "package.json"), "utf8")).homepage.replace(
  /\/?$/,
  "/"
);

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

/**
 * Does this section document a component, or talk about the library?
 *
 * A class reference wants the first and not the second. Both live in
 * `docs-section` elements on pages that load the docs chrome, so the file name
 * cannot tell them apart — and the page describing this very file was swept in
 * as four components named "Why a class API needs this", "The machine
 * reference", "The agent skill" and "Without a skill", each carrying a shell
 * command as its markup.
 *
 * What separates them is a rendered specimen: a component section shows the
 * thing working, and prose does not. Measured inside the section body, since
 * the app shell wrapping every page carries `pg-` classes of its own.
 *
 * Every `<code>` is removed first, not only the sample blocks. Escaped markup
 * quoted inline — "a drawer is `<dialog class="pg-modal pg-drawer">`" — is a
 * description of a component, not an instance of one, and stripping the block
 * form alone let the page explaining this file back into the reference as a
 * component named "Check whether yours needs this".
 *
 * Including a `<code>` that carries attributes. `<code class="pg-code-inline">`
 * is how prose sets a term in monospace, and matching only the bare tag left
 * that `class="pg-…"` in the body — which is the whole test. A section of the
 * AI page shipped as a component called "Starting from a whole page", carrying
 * three shell commands fenced as `html`.
 */
const documentsComponent = (body) =>
  /class="[^"]*\bpg-/.test(body.replace(/<code\b[^>]*>[\s\S]*?<\/code>/g, ""));

/**
 * Sections kept although they document no component.
 *
 * Install is prose and qualified only by accident, through the `pg-code-inline`
 * on a word in a sentence — so tightening the test above dropped it. It had
 * been in the reference since the first release, and it is where an agent
 * learns that the stylesheet is imported as `pugna-ui/css`, which is not
 * derivable from any component's markup. Named here rather than left to a
 * coincidence, so it stays for a reason that survives an edit to the prose.
 */
const KEEP = new Set(["install"]);

const SAMPLE_PATTERN = /<div class="docs-code"[^>]*><code>([\s\S]*?)<\/code><\/div>/g;

/** Every code sample in a block of HTML, in document order. */
function snippets(body) {
  return [...body.matchAll(SAMPLE_PATTERN)]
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

/**
 * The token names, read out of the compiled stylesheet.
 *
 * Taken from the CSS rather than from the documentation prose that describes
 * it, because this is the one part of the reference where an agent needs the
 * exhaustive list and not an example: a token name is either right or it
 * resolves to nothing, and `--pg-space-4` is not guessable from `--pg-space-3`
 * existing. Names only — a value belongs to a theme and a colour scheme, and
 * printing one would state as fact something true in a fifth of the cases.
 *
 * Local properties a component declares for itself (`--pg-btn-height`) are left
 * out: they are internal wiring, not surface a consumer builds against.
 */
function tokenReference() {
  const css = readFileSync(resolve(ROOT, "dist/pugna.css"), "utf8");
  const declared = new Set();

  for (const [, , name] of css.matchAll(/(^|[;{\s])(--pg-[a-z0-9-]+)\s*:/g)) {
    declared.add(name);
  }

  const components = new Set(
    readdirSync(resolve(ROOT, "src/styles/components"))
      .filter((file) => file.endsWith(".scss"))
      .map((file) => file.replace(/^_|\.scss$/g, ""))
  );

  /** `--pg-btn-height` belongs to the button; `--pg-space-4` belongs to nobody. */
  const isLocal = (name) => {
    const segment = name.slice("--pg-".length).split("-")[0];
    return components.has(segment) || segment === "btn";
  };

  const groups = new Map();
  for (const name of [...declared].filter((name) => !isLocal(name)).sort()) {
    const group = name.slice("--pg-".length).split("-")[0];
    groups.set(group, [...(groups.get(group) ?? []), name]);
  }

  const lines = [
    "## Tokens",
    "",
    "Every custom property the stylesheet declares, grouped by what it names.",
    "Values follow the active theme and colour scheme, so build against the name",
    "and let the theme decide the value.",
    "",
  ];

  for (const [group, names] of [...groups].sort()) {
    lines.push(`### ${group}`, "", names.join(", "), "");
  }

  return lines;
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
      if (!documentsComponent(body) && !KEEP.has(id)) continue;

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

  lines.push(...tokenReference());

  lines.push("## Patterns", "");
  lines.push(
    "Whole screens, for reading rather than copying. They live on the",
    "documentation site, not in the package — `preview/` is not published, so",
    "these paths do not resolve inside `node_modules`.",
    "",
    "Read them for arrangement only. Each one carries `pat-` classes that come",
    "from the documentation's own stylesheet and ship nowhere: markup lifted",
    "wholesale renders half-styled, which is the same silent failure a wrong",
    "`pg-` class produces. Take the `pg-` markup and write your own layout",
    "around it.",
    "",
    "To start from something copyable instead, run `npx pugna-ui page <name>`. It",
    "writes a whole page whose every class is either one this stylesheet ships",
    "or one defined in the file itself, so nothing in it can fail this way.",
    ""
  );
  for (const name of readdirSync(DOCS)
    .filter((file) => file.endsWith(".html"))
    .filter((file) => !isDocumentation(file))
    .sort()) {
    lines.push(`- ${SITE}preview/${name}`);
  }
  lines.push("");

  writeWithRetry(resolve(ROOT, "llms-full.txt"), lines.join("\n"));
  console.log(`LLM reference: ${sections} components, ${samples} samples.`);
}

build();
