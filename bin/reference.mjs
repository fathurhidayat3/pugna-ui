/**
 * Reading the machine reference that ships beside this CLI.
 *
 * Paths resolve from this file rather than the working directory, so the
 * commands answer for the version of Pugna the project actually installed. A
 * CLI that reported a different version's classes than the stylesheet on the
 * page would be worse than no CLI at all: it would be wrong with authority.
 */

import { readFileSync, existsSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

/** The package root — one level up from `bin/`. */
export const PACKAGE = resolve(dirname(fileURLToPath(import.meta.url)), "..");

export const paths = {
  rules: resolve(PACKAGE, "llms.txt"),
  reference: resolve(PACKAGE, "llms-full.txt"),
  stylesheet: resolve(PACKAGE, "dist/pugna.css"),
  skill: resolve(PACKAGE, "skills/building-with-pugna"),
  templates: resolve(PACKAGE, "templates"),
};

/**
 * Reads a shipped file, naming the package rather than the absolute path when
 * it is missing. A user seeing `ENOENT: .../node_modules/pugna-ui/llms-full.txt`
 * learns nothing they can act on; "reinstall the package" is the fix.
 */
export function shipped(file) {
  if (!existsSync(file)) {
    throw new Error(
      `pugna-ui is installed without ${file.slice(PACKAGE.length + 1)}. ` +
        `Reinstall the package.`
    );
  }
  return readFileSync(file, "utf8");
}

/**
 * The reference split into its `##` sections.
 *
 * Returns them in document order, which is the order the documentation site
 * presents components in — grouped by what they are for rather than
 * alphabetically, so `--list` reads like the sidebar a human already knows.
 */
export function sections() {
  const text = shipped(paths.reference);
  const found = [];
  const heading = /^## (.+)$/gm;

  let previous = null;
  let match;
  while ((match = heading.exec(text))) {
    if (previous) {
      found.push({ ...previous, body: text.slice(previous.at, match.index).trim() });
    }
    previous = { name: match[1].trim(), at: match.index };
  }
  if (previous) found.push({ ...previous, body: text.slice(previous.at).trim() });

  return found;
}

/**
 * Finds one section by name.
 *
 * Matched loosely on purpose: an agent asks for `Button` having read `pg-btn`,
 * for `fab` having read the class rather than the title, and for `code` when
 * the section is called "Code block". An exact-match lookup answers "not
 * found" to all three and sends it back to guessing, which is the failure this
 * whole CLI exists to remove.
 */
export function findSection(query) {
  const all = sections();
  const wanted = query.toLowerCase().replace(/[^a-z0-9]/g, "");

  const score = (name) => {
    const flat = name.toLowerCase().replace(/[^a-z0-9]/g, "");
    if (flat === wanted) return 3;
    if (flat.startsWith(wanted)) return 2;
    if (flat.includes(wanted)) return 1;
    // "fab" should reach "Floating action button"; initials are how people
    // shorten a multi-word component name.
    const initials = name
      .split(/\s+/)
      .map((word) => word[0]?.toLowerCase() ?? "")
      .join("");
    return initials === wanted ? 2 : 0;
  };

  const ranked = all
    .map((section) => ({ section, rank: score(section.name) }))
    .filter((entry) => entry.rank > 0)
    .sort((a, b) => b.rank - a.rank);

  return {
    match: ranked[0]?.section ?? null,
    // Everything that also matched, so an ambiguous query can say what it
    // could have meant rather than silently picking one.
    alternatives: ranked.slice(1, 6).map((entry) => entry.section.name),
  };
}

/** The token groups, read out of the reference's own Tokens section. */
export function tokenGroups() {
  const tokens = sections().find((section) => section.name === "Tokens");
  if (!tokens) return [];

  const groups = [];
  const heading = /^### (.+)$/gm;

  let previous = null;
  let match;
  while ((match = heading.exec(tokens.body))) {
    if (previous) {
      groups.push({
        name: previous.name,
        names: names(tokens.body.slice(previous.at, match.index)),
      });
    }
    previous = { name: match[1].trim(), at: match.index };
  }
  if (previous) {
    groups.push({ name: previous.name, names: names(tokens.body.slice(previous.at)) });
  }

  return groups;
}

function names(block) {
  return [...block.matchAll(/--pg-[a-z0-9-]+/g)].map((match) => match[0]);
}
