import { describe, it, expect, afterAll } from "vitest";
import { mkdtempSync, readFileSync, readdirSync, rmSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

// @ts-expect-error — the CLI is plain JavaScript, shipped as-is.
import { check } from "../bin/check.mjs";
// @ts-expect-error — as above.
import { page, templates } from "../bin/page.mjs";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const TEMPLATES = resolve(ROOT, "templates");

const workspaces: string[] = [];
function workspace(): string {
  const made = mkdtempSync(resolve(tmpdir(), "pugna-page-"));
  workspaces.push(made);
  return made;
}

afterAll(() => {
  for (const made of workspaces) rmSync(made, { recursive: true, force: true });
});

/**
 * A starter page is the one piece of markup this project hands someone to keep.
 *
 * Everything else it ships is either a class the stylesheet defines or a
 * documentation page that gets read and closed. A template is copied into a
 * project and edited for months, so a wrong class in one is not a broken demo —
 * it is a broken class in every project started from it, rendering unstyled
 * with nothing in the console.
 */
describe("starter pages", () => {
  const names = templates();

  it("ships at least one", () => {
    expect(names.length).toBeGreaterThan(0);
    expect(names).toContain("shop");
  });

  it("uses only classes this version defines", () => {
    // The same check consumers are told to run, run here, so a template cannot
    // ship the mistake the command exists to catch.
    const result = check([TEMPLATES]);
    expect(result.checked).toBeGreaterThan(0);
    expect(
      result.missing.map((use: { file: string; name: string }) => `${use.file}: ${use.name}`)
    ).toEqual([]);
  });

  it("carries no class from the documentation's own stylesheet", () => {
    // `pat-` is what makes the site's patterns uncopyable. A template that
    // borrowed one would look right here and render half-styled everywhere
    // else — the failure this whole file guards.
    for (const name of names) {
      const html = readFileSync(resolve(TEMPLATES, `${name}.html`), "utf8");
      expect(html, `${name}.html borrows a documentation class`).not.toMatch(/\bpat-[a-z]/);
    }
  });

  it("defines every non-Pugna class it uses", () => {
    // The promise made in the file's own comment: `pg-` is Pugna's, everything
    // else is defined in the page and therefore the consumer's. An `app-` class
    // with no rule is dead markup shipped as a starting point.
    for (const name of names) {
      const html = readFileSync(resolve(TEMPLATES, `${name}.html`), "utf8");
      const style = /<style>([\s\S]*?)<\/style>/.exec(html)?.[1] ?? "";

      const used = new Set<string>();
      for (const attribute of html.matchAll(/class="([^"]*)"/g)) {
        for (const one of attribute[1].split(/\s+/).filter(Boolean)) {
          if (!one.startsWith("pg-")) used.add(one);
        }
      }

      const undefined_ = [...used].filter((one) => !style.includes(`.${one}`));
      expect(undefined_, `${name}.html uses classes it never defines`).toEqual([]);
    }
  });

  it("links the stylesheet at a path that resolves from a project root", () => {
    for (const name of names) {
      const html = readFileSync(resolve(TEMPLATES, `${name}.html`), "utf8");
      expect(html).toContain("node_modules/pugna-ui/dist/pugna.css");
    }
  });
});

describe("pugna page", () => {
  it("writes the template into the project", () => {
    const cwd = workspace();
    const written = page("shop", { cwd });

    expect(existsSync(written)).toBe(true);
    expect(readFileSync(written, "utf8")).toEqual(
      readFileSync(resolve(TEMPLATES, "shop.html"), "utf8")
    );
  });

  it("honours --out, creating directories on the way", () => {
    const cwd = workspace();
    const written = page("shop", { cwd, out: "src/pages/storefront.html" });

    expect(written).toContain("storefront.html");
    expect(existsSync(written)).toBe(true);
  });

  it("refuses to overwrite unless told to", () => {
    // The caller is usually an agent running unattended. Replacing someone's
    // edited page silently is the one failure that costs more than the command
    // saves.
    const cwd = workspace();
    page("shop", { cwd });

    expect(() => page("shop", { cwd })).toThrow(/already exists/);
    expect(() => page("shop", { cwd, force: true })).not.toThrow();
  });

  it("names the alternatives when asked for one that does not exist", () => {
    const cwd = workspace();
    expect(() => page("dashbord", { cwd })).toThrow(/Available: .*shop/);
  });
});

/**
 * Every command this project prints or documents has to run where it is read.
 *
 * The package installs two bins, `pugna` and `pugna-ui`. `npx pugna` resolves
 * only once pugna-ui is already a dependency, because npx matches the bin to
 * the spec name; outside such a project it goes looking for a registry package
 * called `pugna` and fails with "could not determine executable to run". Every
 * command was documented in that form, including the ones a reader meets
 * before installing anything.
 *
 * `npx pugna-ui` resolves in both cases, so it is the only form worth
 * teaching, and the difference is invisible from inside this repository —
 * which is why it is asserted rather than remembered.
 */
describe("documented commands", () => {
  const sources = [
    "README.md",
    "bin/pugna.mjs",
    "bin/init.mjs",
    "bin/setup.mjs",
    "scripts/build-llms.mjs",
    "preview/ai.html",
    "preview/index.html",
    "llms.txt",
    "llms-full.txt",
    "skills/building-with-pugna/SKILL.md",
  ];

  // Quoted deliberately, as the form that does not work — the same treatment
  // DELIBERATE_COUNTEREXAMPLES gets in llms-reference.test.ts, and excluded by
  // exact line rather than by loosening the pattern, so a real instruction
  // written in the broken form still fails.
  const EXPLAINS_THE_BROKEN_FORM = [
    "// installs. `npx pugna` only resolves once pugna-ui is a dependency of the",
  ];

  it("never tells a reader to run `npx pugna`", () => {
    const offenders: string[] = [];

    for (const file of sources) {
      const path = resolve(ROOT, file);
      if (!existsSync(path)) continue;

      const contents = readFileSync(path, "utf8");
      for (const [at, line] of contents.split("\n").entries()) {
        if (EXPLAINS_THE_BROKEN_FORM.includes(line.trim())) continue;
        // `npx pugna` followed by anything that is not the `-ui` suffix.
        if (/npx pugna(?![-\w])/.test(line)) offenders.push(`${file}:${at + 1}  ${line.trim()}`);
      }
    }

    expect(
      offenders,
      "`npx pugna` fails in any project that has not installed pugna-ui yet. " +
        "Write `npx pugna-ui` instead — it resolves in both cases."
    ).toEqual([]);
  });
});

/**
 * The directory has to be in `files`, or every one of these passes here and the
 * command throws ENOENT in the only place it runs.
 */
describe("packaging", () => {
  it("publishes the templates", () => {
    const manifest = JSON.parse(readFileSync(resolve(ROOT, "package.json"), "utf8"));
    expect(manifest.files).toContain("templates");
  });

  it("exposes a bin named after the package, so npx can find it", () => {
    // `npx pugna-ui setup` is the documented cold start, and npx resolves the
    // bin whose name matches the spec. With only `pugna` declared, npx found
    // no match and exited 0 having done nothing — success, silently, which is
    // worse than an error for a command whose whole job is the first run.
    const manifest = JSON.parse(readFileSync(resolve(ROOT, "package.json"), "utf8"));
    expect(Object.keys(manifest.bin)).toContain(manifest.name);
  });

  it("ships every file the directory holds", () => {
    expect(readdirSync(TEMPLATES).filter((file) => file.endsWith(".html")).length).toBe(
      templates().length
    );
  });
});
