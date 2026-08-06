/**
 * Verifying that every Pugna class in a project is a class Pugna defines.
 *
 * This is the command the rest of the CLI exists to support. A misspelt class
 * is not an error anywhere in the stack: the HTML parses, the CSS matches
 * nothing, the console stays empty, and an unstyled element renders. The defect
 * survives review because it looks like a styling opinion rather than a typo.
 * Nothing else in a normal toolchain will catch it — a linter does not know
 * which strings are class names, and a type checker never sees inside one.
 *
 * So the check is worth having in CI even for a project whose humans write all
 * the markup, and it is the difference between an agent that guesses well and
 * one that can tell whether it guessed.
 */

import { readFileSync, readdirSync, statSync } from "node:fs";
import { resolve, relative, extname } from "node:path";
import { paths, shipped } from "./reference.mjs";

/** Files that can carry a class attribute. Templating languages included. */
const MARKUP = new Set([
  ".html", ".htm", ".xhtml",
  ".jsx", ".tsx", ".js", ".ts", ".mjs",
  ".vue", ".svelte", ".astro",
  ".erb", ".haml", ".slim",
  ".php", ".twig", ".blade",
  ".hbs", ".handlebars", ".mustache", ".ejs", ".njk", ".liquid",
  ".jinja", ".jinja2", ".j2", ".html.tera",
  ".razor", ".cshtml", ".heex", ".eex", ".gohtml", ".tmpl",
]);

/** Directories never worth walking, and expensive when they are large. */
const SKIP = new Set([
  "node_modules", ".git", "dist", "build", ".next", ".nuxt", ".svelte-kit",
  "out", "coverage", "vendor", ".venv", "__pycache__", ".cache",
]);

/**
 * Every class the stylesheet defines, plus the blocks its parts imply.
 *
 * A root class does not always carry rules of its own. `.pg-breadcrumb` styles
 * nothing directly — the stylesheet reaches its children through
 * `.pg-breadcrumb__list` and `.pg-breadcrumb__item` — yet the root is required
 * markup and naming it is correct. Reading selectors alone reported it as
 * undefined on this repository's own documentation, which is the false positive
 * that would teach someone to ignore the output.
 *
 * So a BEM part vouches for its block: `pg-breadcrumb__list` proves
 * `pg-breadcrumb` is real. A genuine invention is still caught, because
 * `pg-button` has no parts anywhere to vouch for it.
 */
export function definedClasses(css) {
  const found = new Set();

  for (const [, name] of css.matchAll(/\.(pg-[a-zA-Z0-9_-]+)/g)) {
    found.add(name);
    const block = name.split(/__|--/)[0];
    if (block !== name) found.add(block);
  }

  return found;
}

/**
 * Every Pugna class a file references, with the line it sits on.
 *
 * Read out of class attributes rather than the whole file, because a token in
 * an inline style (`--pg-space-4`) and a behavior's hook (`data-pg-modal`) are
 * both legitimate `pg-` strings that name no class. Scanning the raw text
 * reported all of them as missing, which is the kind of noise that gets a check
 * switched off.
 */
export function usedClasses(source) {
  const uses = [];
  // class / className / :class / class:list, quoted or braced. The value is
  // taken loosely and mined for pg- tokens, so JSX expressions and Vue object
  // syntax are covered without parsing either language.
  const attribute = /(?:class(?:Name|:list)?|:class)\s*=\s*(?:"([^"]*)"|'([^']*)'|\{([^}]*)\}|`([^`]*)`)/g;

  let match;
  while ((match = attribute.exec(source))) {
    const value = match[1] ?? match[2] ?? match[3] ?? match[4] ?? "";
    const at = match.index;

    for (const [, name] of value.matchAll(/(pg-[a-zA-Z0-9_-]*)/g)) {
      uses.push({ name, line: lineOf(source, at) });
    }
  }

  // Svelte's directive form names the class outside any attribute value.
  for (const match of source.matchAll(/class:(pg-[a-zA-Z0-9_-]+)/g)) {
    uses.push({ name: match[1], line: lineOf(source, match.index) });
  }

  return uses;
}

function lineOf(source, index) {
  let line = 1;
  for (let at = 0; at < index; at++) if (source[at] === "\n") line += 1;
  return line;
}

/** Walks a path into the markup files under it. */
export function collect(target, found = []) {
  const stats = statSync(target);

  if (stats.isFile()) {
    found.push(target);
    return found;
  }

  for (const entry of readdirSync(target, { withFileTypes: true })) {
    if (entry.isDirectory()) {
      if (SKIP.has(entry.name) || entry.name.startsWith(".")) continue;
      collect(resolve(target, entry.name), found);
    } else if (MARKUP.has(extname(entry.name))) {
      found.push(resolve(target, entry.name));
    }
  }

  return found;
}

/**
 * A name ending in `--` or containing `${` was assembled at runtime
 * (`pg-badge--${intent}`). The prefix is real and the suffix is unknowable
 * here, so it is reported apart from the failures rather than counted as one —
 * a check that cries wolf on every dynamic class is a check nobody keeps.
 */
const isInterpolated = (name) => name.endsWith("-") || name.includes("$");

/**
 * A path the reader can act on. Relative while that stays shorter, absolute
 * once it would climb out of the working directory — `..\..\..\AppData\...`
 * is longer than the real path and harder to paste anywhere.
 */
function display(file) {
  const near = relative(process.cwd(), file);
  return near.startsWith("..") ? file : near;
}

export function check(targets) {
  const defined = definedClasses(shipped(paths.stylesheet));
  const files = targets.flatMap((target) => collect(resolve(target)));

  const missing = [];
  const dynamic = [];
  let checked = 0;

  for (const file of files) {
    const source = readFileSync(file, "utf8");
    for (const use of usedClasses(source)) {
      checked += 1;
      const where = { ...use, file: display(file) };
      if (isInterpolated(use.name)) dynamic.push(where);
      else if (!defined.has(use.name)) missing.push(where);
    }
  }

  return { missing, dynamic, files: files.length, checked, defined: defined.size };
}

/**
 * Suggests what a missing class was probably meant to be.
 *
 * The realistic mistakes are a near-miss on a real name — `pg-button` for
 * `pg-btn`, `pg-card-header` for `pg-card__header` — so edit distance over the
 * defined set answers most of them, and answering is what turns a failure into
 * a fix.
 */
export function suggest(name, defined) {
  let best = null;
  let bestDistance = Infinity;

  for (const candidate of defined) {
    const distance = editDistance(name, candidate);
    if (distance < bestDistance) {
      bestDistance = distance;
      best = candidate;
    }
  }

  // Beyond a third of the name's length the "suggestion" is a different class,
  // and a confident wrong hint costs more than none.
  return bestDistance <= Math.max(2, Math.floor(name.length / 3)) ? best : null;
}

function editDistance(a, b) {
  const row = Array.from({ length: b.length + 1 }, (_, i) => i);

  for (let i = 1; i <= a.length; i++) {
    let previous = row[0];
    row[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const held = row[j];
      row[j] = Math.min(
        row[j] + 1,
        row[j - 1] + 1,
        previous + (a[i - 1] === b[j - 1] ? 0 : 1)
      );
      previous = held;
    }
  }

  return row[b.length];
}
