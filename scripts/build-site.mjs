/**
 * Assembles the deployable documentation site into `_site/`.
 *
 * This existed as six lines of `cp -r` inside the Pages workflow, which made it
 * reproducible in exactly one place: an Ubuntu runner. It could not be run
 * locally to see what would deploy, and no other host could be pointed at it
 * without transcribing the steps and letting the two drift.
 *
 * Nothing here is specific to GitHub Pages. Any static host takes the output:
 * build, then publish `_site`.
 *
 * Two decisions carried over from the workflow, both load-bearing:
 *
 * `preview/` and `dist/` stay siblings, because every documentation page loads
 * `../dist/pugna.css`. Flattening them breaks that relative path, and the point
 * of the docs site is that it is the same tree `npm run dev` serves.
 *
 * `.nojekyll` is written even though most hosts have never heard of Jekyll. On
 * GitHub Pages its absence silently drops every file whose name begins with an
 * underscore — `_docs.css`, `_shell.js`, `_nav.js`, `_preview.js` — which is a
 * site that loads and then does nothing. It costs one empty file to be immune.
 */

import { cp, mkdir, rm, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const OUT = resolve(ROOT, "_site");

async function main() {
  if (!existsSync(resolve(ROOT, "dist"))) {
    throw new Error(
      "dist/ is missing. Run `npm run build` first — the pages load the built " +
        "stylesheet, so a site assembled without it is unstyled."
    );
  }

  await rm(OUT, { recursive: true, force: true });
  await mkdir(OUT, { recursive: true });

  await cp(resolve(ROOT, "preview"), resolve(OUT, "preview"), { recursive: true });
  await cp(resolve(ROOT, "dist"), resolve(OUT, "dist"), { recursive: true });

  // The landing page is a real file at the repo root, so what is previewed
  // locally is byte-for-byte what deploys.
  await cp(resolve(ROOT, "index.html"), resolve(OUT, "index.html"));

  // Served at the site root, where an agent looks for them by convention.
  for (const file of ["llms.txt", "llms-full.txt", "CONTEXT.md", "AGENTS.md"]) {
    await cp(resolve(ROOT, file), resolve(OUT, file));
  }

  await writeFile(resolve(OUT, ".nojekyll"), "");

  console.log("Site assembled in _site/ — publish that directory.");
}

main().catch((error) => {
  console.error(`\nSite assembly failed: ${error.message}\n`);
  process.exitCode = 1;
});
