/// <reference types="vitest/config" />
import { defineConfig } from "vitest/config";

export default defineConfig({
  // The repo still holds v1's generated site in public/, and Vite copies
  // publicDir into outDir even in library mode — which would ship the entire
  // old demo inside the package.
  publicDir: false,
  build: {
    lib: {
      entry: "src/core/index.ts",
      name: "Pugna",
      fileName: (format) => (format === "es" ? "pugna.js" : "pugna.global.js"),
      formats: ["es", "iife"],
    },
    // The stylesheet is produced by Sass into the same folder, so Vite must
    // not clear it.
    emptyOutDir: false,
    sourcemap: true,
    target: "es2022",
  },
  test: {
    environment: "happy-dom",
    include: ["src/core/**/*.test.ts", "tests/**/*.test.ts"],
    // Worker threads rather than forked processes: this machine intermittently
    // fails to spawn child processes with EBUSY, which took the whole run down
    // before a single test was collected. Threads need no spawn.
    pool: "threads",
  },
});
