/**
 * The whole build, in one Node process.
 *
 * `npm run a && npm run b && npm run c` spawns a fresh npm — and a fresh set of
 * .bin shims — per step, and on this Windows machine that intermittently fails
 * with "The process cannot access the file because it is being used by another
 * process" before the step even starts. It failed about half of all runs, with
 * no relation to what was being compiled.
 *
 * Running the phases here spawns node directly (or calls a JS API), so there
 * are no npm sub-processes and no shim resolution to trip over.
 */

import { spawnSync } from "node:child_process";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { build as viteBuild } from "vite";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");

/**
 * Spawns node on a script, retrying only when the SPAWN failed rather than the
 * script. A file lock on this machine surfaces as `error` being set or `status`
 * coming back null; a genuine compile error gives a real non-zero exit code and
 * is never retried, so a type error still fails immediately with its own output.
 */
function runNode(scriptPath, label, args = [], attempts = 4) {
  for (let attempt = 1; attempt <= attempts; attempt++) {
    const result = spawnSync(process.execPath, [resolve(ROOT, scriptPath), ...args], {
      stdio: "inherit",
      cwd: ROOT,
    });

    if (result.status === 0) return;

    const spawnFailed = Boolean(result.error) || result.status === null;
    if (!spawnFailed) {
      throw new Error(`${label} failed with exit code ${result.status}`);
    }
    if (attempt === attempts) {
      throw new Error(
        `${label} could not be started after ${attempts} attempts` +
          (result.error ? `: ${result.error.message}` : "")
      );
    }
    console.error(`  ${label}: could not start, retrying (${attempt}/${attempts - 1})`);
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, attempt * 250);
  }
}

async function main() {
  console.log("\n> tokens");
  runNode("scripts/build-tokens.mjs", "build:tokens");

  console.log("\n> stylesheets");
  runNode("scripts/build-css.mjs", "build:css");

  console.log("\n> bundle");
  // Vite's JS API, so no binary is resolved through node_modules/.bin.
  await viteBuild({ root: ROOT, logLevel: "warn" });
  console.log("  dist/pugna.js and dist/pugna.global.js");

  console.log("\n> declarations");
  runNode("node_modules/typescript/bin/tsc", "tsc", ["-p", "tsconfig.json"]);
  console.log("  dist/*.d.ts");

  // The docs search index is derived from the documentation HTML, so it goes
  // stale silently whenever a page gains or loses a section. Building it here
  // means it cannot drift from the pages it describes.
  console.log("\n> docs index");
  runNode("scripts/build-docs-index.mjs", "build:docs-index");

  // Derived from the same pages, and stale the moment they change, so it is
  // generated here rather than remembered.
  console.log("\n> llm reference");
  runNode("scripts/build-llms.mjs", "build:llms");
}

main()
  .then(() => console.log("\nBuild complete.\n"))
  .catch((error) => {
    console.error(`\nBuild failed: ${error.message}\n`);
    process.exitCode = 1;
  });
