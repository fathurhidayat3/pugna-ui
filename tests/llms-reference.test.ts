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
const skill = readFileSync(
  resolve(ROOT, "skills/building-with-pugna/SKILL.md"),
  "utf8"
);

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

/**
 * Every path the reference hands an agent has to resolve where the agent is.
 *
 * The reference is read from inside `node_modules/pugna-ui`, so a path is only
 * usable if `files` publishes what it names. The Patterns section listed
 * `preview/shop.html` for a release: the directory is not published, so the
 * path resolved to nothing in every project that installed the package, and the
 * agent's next move was to guess the markup — the one outcome this file exists
 * to prevent.
 *
 * Asserted against `files` rather than against a list of known-bad paths, so a
 * future section naming `docs/` or `tests/` fails the same way.
 */
describe("llms-full.txt paths", () => {
  const full = readFileSync(resolve(ROOT, "llms-full.txt"), "utf8");
  const published: string[] = JSON.parse(
    readFileSync(resolve(ROOT, "package.json"), "utf8")
  ).files;

  it("names no repository directory the package does not publish", () => {
    // Bare `word/file.ext` references, ignoring anything inside a URL.
    const withoutUrls = full.replace(/https?:\/\/\S+/g, "");
    const referenced = new Set<string>();
    for (const match of withoutUrls.matchAll(/(?<![\w/.-])([a-z][a-z0-9-]*)\/\S+\.\w+/g)) {
      referenced.add(match[1]);
    }

    const unpublished = [...referenced].filter(
      (directory) =>
        existsSync(resolve(ROOT, directory)) &&
        !published.some((entry) => entry === directory || entry.startsWith(`${directory}/`))
    );

    expect(
      unpublished,
      "These directories exist here and not in the tarball, so the path is " +
        "dead for every consumer. Link the documentation site instead."
    ).toEqual([]);
  });

  it("links its patterns rather than pointing into the package", () => {
    const patterns = full.slice(full.indexOf("## Patterns"));
    const listed = [...patterns.matchAll(/^- (\S+)$/gm)].map((match) => match[1]);

    expect(listed.length).toBeGreaterThan(0);
    for (const entry of listed) {
      expect(entry, "a pattern an installed package cannot open").toMatch(/^https:\/\//);
    }
  });

  it("fences no shell command as markup", () => {
    // A prose section that qualifies as a component ships its shell commands
    // as ```html, and an agent quoting the reference emits `npx pugna-ui page`
    // into a template. It happened: `<code class="pg-code-inline">` in a
    // sentence carried a pg- class past the filter, and a section of the AI
    // page shipped as a component called "Starting from a whole page".
    // Install is kept deliberately although it documents no component, and a
    // command is what it is for. Everywhere else, a command is the symptom.
    const PROSE = new Set(["Install"]);

    const commands: string[] = [];
    for (const [, title, body] of full.matchAll(/^## (.+)$\n([\s\S]*?)(?=^## |\Z)/gm)) {
      if (PROSE.has(title.trim())) continue;
      for (const [, block] of body.matchAll(/```html\n([\s\S]*?)```/g)) {
        if (/^(npx|npm|pnpm|yarn|bun|node) /.test(block.trim())) {
          commands.push(`${title.trim()}: ${block.trim().split("\n")[0]}`);
        }
      }
    }

    expect(
      commands,
      "These are shell commands fenced as markup. The section they belong to " +
        "is prose that the component filter let through."
    ).toEqual([]);
  });

  it("says the patterns carry classes the stylesheet does not ship", () => {
    // Copying one wholesale is the failure this section invites if unqualified:
    // `pat-` comes from the docs stylesheet, so the page renders half-styled
    // with nothing in the console.
    const patterns = full.slice(full.indexOf("## Patterns"));
    expect(patterns).toContain("pat-");
    expect(css).not.toContain(".pat-");
  });
});

/**
 * The skill teaches the same class names to the same kind of reader, so it
 * carries the same risk and gets the same guard.
 *
 * Its `pg-button` and `pg-card-header` are quoted deliberately, as examples of
 * plausible names that do not exist — the one thing the skill exists to stop.
 * They are excluded by name rather than by loosening the check, so a third
 * invented class still fails.
 */
const DELIBERATE_COUNTEREXAMPLES = ["pg-button", "pg-button--primary", "pg-card-header"];

describe("building-with-pugna skill", () => {
  const named = classesNamed(skill).filter(
    (name) => !DELIBERATE_COUNTEREXAMPLES.includes(name)
  );

  it("names enough classes for the check to mean something", () => {
    expect(named.length).toBeGreaterThan(10);
  });

  it("names only classes the stylesheet actually ships", () => {
    const missing = named.filter((name) => !css.includes(`.${name}`));
    expect(missing).toEqual([]);
  });

  it("still shows the counterexamples it warns about", () => {
    // If these ever became real classes, the warning would be teaching a
    // mistake of its own.
    for (const name of DELIBERATE_COUNTEREXAMPLES) {
      expect(skill, `${name} is quoted as a wrong name`).toContain(name);
      expect(css, `${name} now exists, so the warning is wrong`).not.toContain(
        `.${name}`
      );
    }
  });

  it("declares itself model-invoked, with triggers", () => {
    // The agent has to reach this on its own: nobody types a skill name when
    // they ask for a settings page. A description is what makes that possible.
    const frontmatter = /^---\n([\s\S]*?)\n---/.exec(skill)?.[1] ?? "";
    expect(frontmatter).toMatch(/^name: building-with-pugna$/m);
    expect(frontmatter).toMatch(/^description: \S/m);
    expect(frontmatter).not.toMatch(/disable-model-invocation:\s*true/);
    expect(frontmatter).toContain("Use when");
  });
});
