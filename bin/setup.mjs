/**
 * One command, for the sentence people actually type.
 *
 * The individual commands each answer a question someone had to know to ask.
 * "Install pugna-ui and set it up with a shop homepage" is one instruction, and
 * turning it into four — install, init, page, check — is work handed back to
 * the person who asked, or to an assistant that has to guess the order and
 * usually skips `check`, which is the only step that catches the failure this
 * package is built around.
 *
 * So `setup` is the composition, and the others stay for the cases it does not
 * cover. It is reachable before the package is a dependency — `npx pugna-ui
 * setup` — because the first run is by definition in a project that does not
 * have it yet.
 */

import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { init } from "./init.mjs";
import { page, templates } from "./page.mjs";

/**
 * Is Pugna a dependency of the project being set up?
 *
 * Asked of the project rather than of this file, because run through `npx` this
 * code executes from a cache directory outside it. The stylesheet the template
 * links, and every path the agent instructions name, resolve inside the
 * project's `node_modules` or nowhere.
 */
function installed(cwd) {
  return existsSync(resolve(cwd, "node_modules/pugna-ui/package.json"));
}

/**
 * Runs a command with its output attached to this terminal.
 *
 * `npm install` is the slowest step and the one most likely to fail on
 * something the caller has to see — a registry timeout, a peer conflict.
 * Swallowing its output to keep this tidy would report "setup failed" and
 * nothing else.
 */
function run(command, args, cwd) {
  const result = spawnSync(command, args, {
    cwd,
    stdio: "inherit",
    shell: process.platform === "win32",
  });
  return result.status === 0;
}

export function setup({
  cwd = process.cwd(),
  agent = "agents",
  pageName,
  out,
  force = false,
  install = true,
  version,
} = {}) {
  const steps = [];

  if (install && !installed(cwd)) {
    console.log(`Installing pugna-ui…\n`);
    const spec = version ? `pugna-ui@${version}` : "pugna-ui";
    if (!run("npm", ["install", spec], cwd)) {
      throw new Error(
        `npm install ${spec} failed. Fix the error above, then run this again.`
      );
    }
    steps.push({ action: "installed", file: "pugna-ui" });
  } else if (install) {
    steps.push({ action: "present", file: "pugna-ui" });
  }

  for (const entry of init({ agent, cwd })) steps.push(entry);

  if (pageName) {
    const written = page(pageName, { out, cwd, force });
    steps.push({
      action: "created",
      file: written.startsWith(cwd) ? written.slice(cwd.length + 1) : written,
    });
  }

  return steps;
}

/** The closing instructions, which are the same three every time. */
export function nextSteps(pageName) {
  return [
    `Next, in this session:`,
    `  1. Read node_modules/pugna-ui/llms.txt before writing any pg- class.`,
    pageName
      ? `  2. Edit the page above. Its pg- classes are Pugna's; its app- classes are yours.`
      : `  2. npx pugna-ui page ${templates()[0] ?? "<name>"}   — a starting page, if you want one.`,
    `  3. npx pugna-ui check          — before you call the work done.`,
  ];
}
