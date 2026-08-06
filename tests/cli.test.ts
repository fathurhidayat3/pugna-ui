import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { mkdtempSync, rmSync, writeFileSync, readFileSync, mkdirSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

// @ts-expect-error — the CLI is plain JavaScript, shipped as-is.
import { definedClasses, usedClasses, suggest, check } from "../bin/check.mjs";
// @ts-expect-error — as above.
import { findSection, sections, tokenGroups } from "../bin/reference.mjs";
// @ts-expect-error — as above.
import { merge, block, init } from "../bin/init.mjs";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");

let workspace: string;

beforeAll(() => {
  workspace = mkdtempSync(resolve(tmpdir(), "pugna-cli-"));
});

afterAll(() => {
  rmSync(workspace, { recursive: true, force: true });
});

function fixture(name: string, contents: string): string {
  const file = resolve(workspace, name);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, contents, "utf8");
  return file;
}

describe("class extraction", () => {
  it("reads classes out of attributes and leaves tokens alone", () => {
    // A token in an inline style and a behavior hook are both legitimate `pg-`
    // strings that name no class. Reporting them made the check unusable.
    const source = `
      <div class="pg-card" style="padding: var(--pg-space-4)">
        <button class="pg-btn pg-btn--sm" data-pg-modal="#x">Open</button>
      </div>`;

    expect(usedClasses(source).map((use: { name: string }) => use.name)).toEqual([
      "pg-card",
      "pg-btn",
      "pg-btn--sm",
    ]);
  });

  it("covers the attribute spellings the frameworks use", () => {
    const source = [
      `<div className="pg-alert">`,
      `<div :class="{ 'pg-badge': true }">`,
      `<div class:pg-nav__item={active}>`,
      "<div className={`pg-toast ${tone}`}>",
    ].join("\n");

    const names = usedClasses(source).map((use: { name: string }) => use.name);
    expect(names).toContain("pg-alert");
    expect(names).toContain("pg-badge");
    expect(names).toContain("pg-nav__item");
    expect(names).toContain("pg-toast");
  });

  it("reports the line a class sits on", () => {
    const source = `<div>\n\n<span class="pg-badge">x</span>`;
    expect(usedClasses(source)[0].line).toBe(3);
  });
});

describe("defined classes", () => {
  const css = readFileSync(resolve(ROOT, "dist/pugna.css"), "utf8");
  const defined = definedClasses(css);

  it("accepts a block whose CSS only styles its parts", () => {
    // `.pg-breadcrumb` carries no rules of its own — the stylesheet reaches its
    // children instead — but the root is required markup. Reading selectors
    // alone called it undefined on this repository's own documentation.
    expect(defined.has("pg-breadcrumb__list")).toBe(true);
    expect(defined.has("pg-breadcrumb")).toBe(true);
  });

  it("still rejects a name nothing vouches for", () => {
    expect(defined.has("pg-button")).toBe(false);
    expect(defined.has("pg-card-header")).toBe(false);
  });
});

describe("check", () => {
  it("passes the documentation site it ships with", () => {
    const result = check([resolve(ROOT, "preview")]);
    expect(
      result.missing,
      "The docs use a class this version does not define."
    ).toEqual([]);
    expect(result.checked).toBeGreaterThan(100);
  });

  it("fails on an invented class, or it is guarding nothing", () => {
    const file = fixture("invented.html", `<button class="pg-button">Save</button>`);
    const result = check([file]);

    expect(result.missing).toHaveLength(1);
    expect(result.missing[0].name).toBe("pg-button");
    expect(result.missing[0].line).toBe(1);
  });

  it("sets a runtime-built name apart instead of failing on it", () => {
    // `pg-badge--${intent}` has a real prefix and an unknowable suffix. A check
    // that cries wolf on every dynamic class is one nobody keeps.
    const file = fixture("dynamic.jsx", "<span className={`pg-badge--${intent}`} />");
    const result = check([file]);

    expect(result.missing).toEqual([]);
    expect(result.dynamic).toHaveLength(1);
  });

  it("suggests the real name for the mistakes people make", () => {
    const defined = definedClasses(readFileSync(resolve(ROOT, "dist/pugna.css"), "utf8"));

    expect(suggest("pg-button", defined)).toBe("pg-btn");
    expect(suggest("pg-card-header", defined)).toBe("pg-card__header");
    // Nothing close enough: a confident wrong hint costs more than none.
    expect(suggest("pg-completely-unrelated-thing", defined)).toBeNull();
  });
});

describe("reference lookup", () => {
  it("finds a component by the name a reader has", () => {
    expect(findSection("Button").match?.name).toBe("Button");
    expect(findSection("button").match?.name).toBe("Button");
    // Asked for by initials, having read the class rather than the title.
    expect(findSection("fab").match?.name).toBe("Floating action button");
    // Asked for by a partial name.
    expect(findSection("code").match?.name).toBe("Code block");
  });

  it("carries the markup, not only the heading", () => {
    expect(findSection("Button").match?.body).toContain("pg-btn--outline");
  });

  it("exposes the token groups an agent builds against", () => {
    const groups = tokenGroups();
    const space = groups.find((group: { name: string }) => group.name === "space");

    expect(space.names).toContain("--pg-space-4");
    expect(sections().length).toBeGreaterThan(20);
  });
});

describe("init", () => {
  it("rewrites its own block rather than appending a second copy", () => {
    // Re-running is the normal case — after a version bump, or when a project
    // adds a second assistant. Appending would leave two copies and no way to
    // tell which is current.
    const once = merge("# Project\n\nSome rules.\n", block());
    const twice = merge(once, block());

    expect(twice).toBe(once);
    expect([...twice.matchAll(/<!-- pugna:start -->/g)]).toHaveLength(1);
  });

  it("keeps what the file already said", () => {
    const merged = merge("# Project\n\nExisting rules.\n", block());
    expect(merged).toContain("Existing rules.");
  });

  it("writes the instructions and installs the skill", () => {
    const project = mkdtempSync(resolve(tmpdir(), "pugna-init-"));
    try {
      const written = init({ cwd: project, agent: "claude" });

      expect(written.map((entry: { file: string }) => entry.file)).toContain("CLAUDE.md");
      expect(readFileSync(resolve(project, "CLAUDE.md"), "utf8")).toContain(
        "node_modules/pugna-ui/llms.txt"
      );
      expect(
        existsSync(resolve(project, ".claude/skills/building-with-pugna/SKILL.md"))
      ).toBe(true);
    } finally {
      rmSync(project, { recursive: true, force: true });
    }
  });

  it("refuses an agent it has no target for", () => {
    expect(() => init({ cwd: workspace, agent: "nonexistent" })).toThrow(/Unknown agent/);
  });
});
