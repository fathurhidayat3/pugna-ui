/**
 * Installing Pugna's agent context into a consuming project.
 *
 * The instructions point at `node_modules/pugna-ui/...` rather than inlining
 * the reference, which is what makes re-running this cheap and a version bump
 * a no-op: the files those paths name ship inside the package, so they already
 * describe whatever version is installed. Copying the reference into the
 * project would create a second copy to keep in step, and the stale one would
 * be the one the agent reads.
 */

import { cpSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { paths } from "./reference.mjs";

/**
 * Where each tool looks for its instructions.
 *
 * `AGENTS.md` is the default because it is the file the most tools read, and a
 * project that adopts a second assistant tomorrow does not have to run this
 * again.
 */
export const TARGETS = {
  agents: "AGENTS.md",
  claude: "CLAUDE.md",
  cursor: ".cursorrules",
  codex: "AGENTS.md",
  copilot: ".github/copilot-instructions.md",
  windsurf: ".windsurfrules",
};

const START = "<!-- pugna:start -->";
const END = "<!-- pugna:end -->";

/**
 * The block written into the project's instructions.
 *
 * It leads with the failure rather than the API, because an agent that knows a
 * wrong class fails silently has a reason to spend a read; one told merely that
 * documentation exists will trust its own recall instead.
 */
export function block() {
  return `${START}
## UI: Pugna

This project styles its markup with Pugna. Every class is prefixed \`pg-\`, and
a class that does not exist fails silently — the HTML parses, the CSS matches
nothing, and an unstyled element renders with an empty console.

Before writing or changing any \`pg-\` markup:

1. Read \`node_modules/pugna-ui/llms.txt\` for the rules that decide how classes
   combine: the three axes (variant, intent, size), where state lives, and
   which native element each component is built on.
2. Find the component in \`node_modules/pugna-ui/llms-full.txt\` and quote its
   markup, keeping the element structure and class names exactly as written.
   \`npx pugna-ui component <name>\` prints one section.
3. Run \`npx pugna-ui check\` before you are done. It reports every \`pg-\` class in
   the project that Pugna does not define, which is the only way this class of
   mistake surfaces.

Answer these three before starting; missing one means you are recalling rather
than reading. What is the class for a button? In
\`pg-btn--outline pg-btn--danger\`, which is the variant and which the intent?
What element is a modal, and which classes does a drawer carry?
${END}`;
}

/**
 * Writes the block, replacing a previous one in place.
 *
 * Re-running is the normal case rather than the exception — after a version
 * bump, or when a project adds a second assistant — so appending would leave
 * the file with two copies and the reader with no way to tell which is current.
 */
export function merge(existing, next) {
  if (!existing) return `${next}\n`;

  const start = existing.indexOf(START);
  const end = existing.indexOf(END);

  if (start !== -1 && end !== -1) {
    return existing.slice(0, start) + next + existing.slice(end + END.length);
  }

  return `${existing.trimEnd()}\n\n${next}\n`;
}

export function init({ agent = "agents", cwd = process.cwd(), skill = true } = {}) {
  const target = TARGETS[agent];
  if (!target) {
    throw new Error(
      `Unknown agent "${agent}". Known: ${Object.keys(TARGETS).join(", ")}.`
    );
  }

  const file = resolve(cwd, target);
  const existed = existsSync(file);
  const previous = existed ? readFileSync(file, "utf8") : "";
  const updated = previous.includes(START);

  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, merge(previous, block()), "utf8");

  const done = [{ file: target, action: updated ? "updated" : existed ? "extended" : "created" }];

  // The skill is a directory an agent host discovers on its own, so copying it
  // is what makes the guidance fire without anyone remembering to ask for it.
  if (skill && existsSync(paths.skill)) {
    const into = resolve(cwd, ".claude/skills/building-with-pugna");
    mkdirSync(dirname(into), { recursive: true });
    cpSync(paths.skill, into, { recursive: true });
    done.push({
      file: ".claude/skills/building-with-pugna",
      action: existsSync(into) ? "installed" : "created",
    });
  }

  return done;
}
