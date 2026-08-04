/**
 * Compiles the stylesheets.
 *
 * This exists instead of a plain `sass` CLI call because writing the output on
 * Windows intermittently fails with EBUSY/EPERM — a real-time virus scanner
 * opens the freshly written .css before the next build can replace it. It
 * failed roughly one run in three, which is not a tolerable build.
 *
 * Compilation happens in memory and only the write is retried, so a retry
 * costs a file write rather than a full recompile.
 */

import * as sass from "sass";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { writeWithRetry } from "./write-with-retry.mjs";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");

const TARGETS = [
  { from: "src/styles/index.scss", to: "dist/pugna.css" },
  { from: "src/styles/tokens.scss", to: "dist/tokens.css" },
];

let failed = false;

for (const { from, to } of TARGETS) {
  const input = resolve(ROOT, from);
  const output = resolve(ROOT, to);

  try {
    const result = sass.compile(input, {
      loadPaths: [resolve(ROOT, "src/styles")],
      sourceMap: false,
      style: "expanded",
    });

    const attempts = writeWithRetry(output, result.css);

    const kb = (result.css.length / 1024).toFixed(1);
    console.log(
      `  ${to.padEnd(20)} ${kb.padStart(7)} kB` +
        (attempts > 1 ? `  (write retried ${attempts - 1}x)` : "")
    );
  } catch (error) {
    failed = true;
    console.error(`  ${to}: ${error.message}`);
  }
}

if (failed) process.exitCode = 1;
