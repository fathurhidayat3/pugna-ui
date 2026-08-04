import { writeFileSync, mkdirSync } from "node:fs";
import { dirname } from "node:path";

/**
 * Writes a file, retrying the transient lock failures seen on Windows.
 *
 * Defender's real-time scanning holds a freshly written file open for a moment,
 * and a build that rewrites the same artifact fails with EBUSY/EPERM roughly
 * one run in three. Only the write is retried, never the work that produced the
 * contents.
 *
 * Returns the number of attempts used, so callers can report a retry rather
 * than hiding it.
 */
export function writeWithRetry(file, contents, { retries = 5 } = {}) {
  mkdirSync(dirname(file), { recursive: true });

  for (let attempt = 1; attempt <= retries; attempt++) {
    try {
      writeFileSync(file, contents, "utf8");
      return attempt;
    } catch (error) {
      const transient = ["EBUSY", "EPERM", "EACCES"].includes(error.code);
      if (!transient || attempt === retries) throw error;
      // Synchronous sleep: these scripts are single-purpose and sequential.
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, attempt * 100);
    }
  }
  return retries;
}
