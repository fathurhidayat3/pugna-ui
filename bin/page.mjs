/**
 * Starting a page from shipped classes.
 *
 * The documentation site's patterns answer "what does a screen look like", and
 * for a long time they were also the only answer to "give me a starting point".
 * They are the wrong answer to the second question: they carry `pat-` classes
 * from the documentation's own stylesheet, so a pattern copied into a project
 * renders half-styled with nothing in the console — the same silent failure a
 * wrong `pg-` class produces, arriving by a different route.
 *
 * A template here carries no `pat-` class. Every class in it is either one the
 * stylesheet ships or one defined in the file's own `<style>` block, which
 * belongs to whoever runs this command. `templates.test.ts` runs `check` over
 * the directory, so the first half of that promise is enforced rather than
 * maintained.
 *
 * Writing a file rather than printing one, because the caller is usually an
 * agent acting on "set up a shop homepage for me": a page on stdout is a page
 * it has to re-emit, and re-emitting is where the classes drift.
 */

import { copyFileSync, existsSync, mkdirSync, readdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { paths } from "./reference.mjs";

/** Template names, without the extension, in the order they are listed. */
export function templates() {
  if (!existsSync(paths.templates)) return [];
  return readdirSync(paths.templates)
    .filter((file) => file.endsWith(".html"))
    .map((file) => file.replace(/\.html$/, ""))
    .sort();
}

/**
 * Copies a template into the project.
 *
 * Refuses to overwrite. The command's whole audience is an agent running it
 * unattended, and the cost of a silent overwrite there is someone's afternoon;
 * `--force` is one word for the case where replacing is the intent.
 */
export function page(name, { out, cwd = process.cwd(), force = false } = {}) {
  const available = templates();
  if (!available.includes(name)) {
    throw new Error(
      `No template named "${name}". Available: ${available.join(", ") || "none"}.`
    );
  }

  const destination = resolve(cwd, out ?? `${name}.html`);
  if (existsSync(destination) && !force) {
    throw new Error(
      `${out ?? `${name}.html`} already exists. Pass --force to replace it, ` +
        `or --out to write somewhere else.`
    );
  }

  mkdirSync(dirname(destination), { recursive: true });
  copyFileSync(resolve(paths.templates, `${name}.html`), destination);

  return destination;
}
