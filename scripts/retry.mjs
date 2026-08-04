/**
 * Runs a command, retrying only when it looks like the Windows file-lock flake.
 *
 * Writing into dist/ intermittently fails here with "The process cannot access
 * the file because it is being used by another process" — a real-time virus
 * scanner holding a freshly written artifact. It hit roughly one build in
 * three, which made `npm run build` untrustworthy.
 *
 * The output is matched rather than just the exit code, so a genuine
 * compilation error fails immediately instead of being retried three times and
 * burying its own message.
 *
 *   node scripts/retry.mjs vite build
 */

import { spawnSync } from "node:child_process";
import { delimiter, dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
// npm puts node_modules/.bin on PATH for its own scripts; add it explicitly so
// this wrapper also works when run directly.
const PATH_WITH_BIN = [
  resolve(ROOT, "node_modules/.bin"),
  process.env.PATH ?? "",
].join(delimiter);

const LOCK_PATTERN = /being used by another process|EBUSY|EPERM|resource busy/i;
const ATTEMPTS = 4;

const [command, ...args] = process.argv.slice(2);
if (!command) {
  console.error("retry.mjs: no command given");
  process.exit(2);
}

const sleep = (ms) =>
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);

for (let attempt = 1; attempt <= ATTEMPTS; attempt++) {
  const result = spawnSync(command, args, {
    stdio: ["inherit", "pipe", "pipe"],
    shell: true,
    encoding: "utf8",
    cwd: ROOT,
    env: { ...process.env, PATH: PATH_WITH_BIN, Path: PATH_WITH_BIN },
  });

  const stdout = result.stdout ?? "";
  const stderr = result.stderr ?? "";

  if (result.status === 0) {
    process.stdout.write(stdout);
    process.stderr.write(stderr);
    process.exit(0);
  }

  const locked = LOCK_PATTERN.test(stdout + stderr);
  if (!locked || attempt === ATTEMPTS) {
    process.stdout.write(stdout);
    process.stderr.write(stderr);
    process.exit(result.status ?? 1);
  }

  console.error(`  ${command}: output file was locked, retrying (${attempt}/${ATTEMPTS - 1})`);
  sleep(attempt * 250);
}
