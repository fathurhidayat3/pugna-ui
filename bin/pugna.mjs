#!/usr/bin/env node
/**
 * The Pugna CLI.
 *
 * Exists for one audience: an agent writing markup against a class API, where a
 * wrong class is silent. Every command answers a question such an agent would
 * otherwise answer from recall — what is this component's markup, what tokens
 * exist, and did I get any of it wrong.
 *
 * Zero dependencies, like the rest of the package, and no argument-parsing
 * library: `parseArgs` is only stable from Node 20 and this package supports
 * 18, so flags are parsed here in a dozen lines rather than dropping a
 * supported runtime for convenience.
 */

import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { check, suggest, definedClasses } from "./check.mjs";
import { init, TARGETS } from "./init.mjs";
import { page, templates } from "./page.mjs";
import { setup, nextSteps } from "./setup.mjs";
import { findSection, sections, tokenGroups, paths, shipped, PACKAGE } from "./reference.mjs";

const { version } = JSON.parse(readFileSync(resolve(PACKAGE, "package.json"), "utf8"));

function parse(argv) {
  const positional = [];
  const flags = {};

  for (let at = 0; at < argv.length; at++) {
    const argument = argv[at];
    if (!argument.startsWith("--")) {
      positional.push(argument);
      continue;
    }

    const [name, inline] = argument.slice(2).split("=");
    const next = argv[at + 1];
    if (inline !== undefined) flags[name] = inline;
    else if (next && !next.startsWith("--")) flags[name] = argv[++at];
    else flags[name] = true;
  }

  return { positional, flags };
}

// Spelled `pugna-ui` rather than `pugna`, which is also a bin this package
// installs. `npx pugna` only resolves once pugna-ui is a dependency of the
// project; outside one, npx goes looking for a registry package called `pugna`
// and fails with "could not determine executable to run". `npx pugna-ui`
// resolves in both cases, so it is the only form worth teaching.
const HELP = `pugna-ui ${version}

  npx pugna-ui setup [--page NAME]   Install, add the agent instructions and a page
  npx pugna-ui check [paths...]      Report pg- classes this version does not define
  npx pugna-ui component <name>      Print a component's markup
  npx pugna-ui component --list      List every documented component
  npx pugna-ui tokens [group]        Print token names
  npx pugna-ui rules                 Print the composition rules
  npx pugna-ui init [--agent NAME]   Install agent instructions and the skill
  npx pugna-ui page <name> [--out F] Write a starter page built from shipped classes
  npx pugna-ui page --list           List every starter page

Agents for init: ${Object.keys(TARGETS).join(", ")}.
Starter pages: ${templates().join(", ") || "none"}.

The reference read by these commands ships inside the package, so it always
describes the installed version.`;

const commands = {
  setup({ flags }) {
    const pageName =
      flags.page === true
        ? templates()[0]
        : typeof flags.page === "string"
          ? flags.page
          : undefined;

    const steps = setup({
      agent: typeof flags.agent === "string" ? flags.agent : "agents",
      pageName,
      out: typeof flags.out === "string" ? flags.out : undefined,
      force: flags.force === true,
      install: flags["no-install"] !== true,
      version: typeof flags.version === "string" ? flags.version : undefined,
    });

    console.log("");
    for (const entry of steps) console.log(`${entry.action}  ${entry.file}`);
    console.log("");
    console.log(nextSteps(pageName).join("\n"));
    return 0;
  },

  check({ positional, flags }) {
    const targets = positional.length > 0 ? positional : ["."];
    const result = check(targets);

    if (result.checked === 0) {
      console.log(`No pg- classes found in ${result.files} file(s).`);
      return 0;
    }

    if (result.dynamic.length > 0 && flags.quiet !== true) {
      console.log(`${result.dynamic.length} class name(s) built at runtime, unchecked:`);
      for (const use of result.dynamic.slice(0, 10)) {
        console.log(`  ${use.file}:${use.line}  ${use.name}…`);
      }
      console.log("");
    }

    if (result.missing.length === 0) {
      console.log(
        `All ${result.checked} pg- class uses across ${result.files} file(s) are defined.`
      );
      return 0;
    }

    const defined = definedClasses(shipped(paths.stylesheet));
    console.error(`${result.missing.length} undefined class(es):\n`);
    for (const use of result.missing) {
      const hint = suggest(use.name, defined);
      console.error(`  ${use.file}:${use.line}  ${use.name}${hint ? `  → did you mean ${hint}?` : ""}`);
    }
    console.error(`\nThese render unstyled with no error. \`npx pugna-ui component <name>\` prints the real markup.`);
    return 1;
  },

  component({ positional, flags }) {
    if (flags.list || positional.length === 0) {
      for (const section of sections()) {
        if (section.name !== "Tokens" && section.name !== "Patterns") {
          console.log(section.name);
        }
      }
      return 0;
    }

    const { match, alternatives } = findSection(positional.join(" "));
    if (!match) {
      console.error(`No component matches "${positional.join(" ")}".`);
      console.error(`\`npx pugna-ui component --list\` prints every documented one.`);
      return 1;
    }

    console.log(match.body);
    if (alternatives.length > 0) {
      console.log(`\nAlso matched: ${alternatives.join(", ")}`);
    }
    return 0;
  },

  tokens({ positional }) {
    const groups = tokenGroups();
    const wanted = positional[0]?.toLowerCase();

    const shown = wanted
      ? groups.filter((group) => group.name.toLowerCase().includes(wanted))
      : groups;

    if (shown.length === 0) {
      console.error(`No token group matches "${wanted}".`);
      console.error(`Groups: ${groups.map((group) => group.name).join(", ")}`);
      return 1;
    }

    for (const group of shown) {
      console.log(`${group.name}\n  ${group.names.join("\n  ")}\n`);
    }
    return 0;
  },

  rules() {
    console.log(shipped(paths.rules));
    return 0;
  },

  init({ flags }) {
    const written = init({
      agent: typeof flags.agent === "string" ? flags.agent : "agents",
      skill: flags.skill !== "false" && flags["no-skill"] !== true,
    });

    for (const entry of written) console.log(`${entry.action}  ${entry.file}`);
    console.log(`\nRun again after upgrading Pugna; it rewrites in place.`);

    // The instructions were just written, and an assistant already running
    // read its instruction file at startup — it will not pick these up until
    // the next session. Printing the three that matter is what makes the run
    // that installed them also able to act on them.
    console.log(
      [
        ``,
        `Next, in this session:`,
        `  1. Read node_modules/pugna-ui/llms.txt before writing any pg- class.`,
        `  2. npx pugna-ui page ${templates()[0] ?? "<name>"}   — a starting page, if you want one.`,
        `  3. npx pugna-ui check          — before you call the work done.`,
      ].join("\n")
    );
    return 0;
  },

  page({ positional, flags }) {
    const available = templates();

    if (flags.list) {
      for (const name of available) console.log(name);
      return 0;
    }

    const [name] = positional;
    if (!name) {
      console.error(`Which page? Available: ${available.join(", ") || "none"}.`);
      return 1;
    }

    const written = page(name, {
      out: typeof flags.out === "string" ? flags.out : undefined,
      force: flags.force === true,
    });

    const relative = written.slice(process.cwd().length + 1) || written;
    console.log(`created  ${relative}`);
    console.log(
      [
        ``,
        `It links node_modules/pugna-ui/dist/pugna.css. With a bundler, replace`,
        `that <link> with \`import "pugna-ui/css";\` in your entry file.`,
        ``,
        `The pg- classes are Pugna's. The app- classes in its <style> block are`,
        `yours — rename them, move them, delete what you do not need.`,
      ].join("\n")
    );
    return 0;
  },
};

function main(argv) {
  const { positional, flags } = parse(argv);
  const [name, ...rest] = positional;

  // Only the bare `pugna --version` asks what this is. With a command in
  // front, `--version` is that command's argument — `setup --version 1.0.1`
  // pins what gets installed, and answering it here would install nothing and
  // report success.
  if (flags.version === true && !name) {
    console.log(version);
    return 0;
  }
  if (!name || flags.help || name === "help") {
    console.log(HELP);
    return name && name !== "help" ? 1 : 0;
  }

  const command = commands[name];
  if (!command) {
    console.error(`Unknown command "${name}".\n`);
    console.error(HELP);
    return 1;
  }

  try {
    return command({ positional: rest, flags });
  } catch (error) {
    console.error(error.message);
    return 1;
  }
}

process.exit(main(process.argv.slice(2)));
