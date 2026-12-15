/**
 * Rig chunk budget: finds the lazy WebGL renderer chunk in the last `next build`
 * output, checks it is at most 12 kB gzipped, and checks that no route's
 * first-load JS includes it. Run `npm run build` first.
 *
 *   npm run rig:budget
 */
import { readFileSync, readdirSync } from "node:fs";
import { join, relative } from "node:path";
import { gzipSync } from "node:zlib";

import { chunkBudgetBytes, firstLoadChunks, parseClientReferenceManifest } from "./rig-budget-plan";

const root = join(import.meta.dirname, "..");
const next = join(root, ".next");

/** A uniform name in the renderer's shader source; it survives minification. */
const rendererSignature = "uBattenCount";
/** The rig layer's attribute, in the chunk For You loads up front. */
const layerSignature = '"data-rig-mode"';

function walk(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) =>
    entry.isDirectory() ? walk(join(dir, entry.name)) : [join(dir, entry.name)],
  );
}

const kB = (bytes: number) => `${(bytes / 1024).toFixed(1)} kB`;

const buildManifest = JSON.parse(readFileSync(join(next, "build-manifest.json"), "utf8")) as {
  rootMainFiles: string[];
  polyfillFiles: string[];
};
const shared = [...buildManifest.rootMainFiles, ...buildManifest.polyfillFiles];

const chunkDir = join(next, "static/chunks");
const rendererChunks = walk(chunkDir)
  .filter((file) => file.endsWith(".js") && readFileSync(file, "utf8").includes(rendererSignature))
  .map((file) => relative(next, file));

let failed = false;
const report = (ok: boolean, line: string) => {
  if (!ok) failed = true;
  console.log(`${ok ? "PASS" : "FAIL"}  ${line}`);
};

if (rendererChunks.length !== 1) {
  report(false, `expected one chunk holding "${rendererSignature}", found ${rendererChunks.length}`);
  process.exit(1);
}
const [rendererChunk] = rendererChunks;
const gzipped = gzipSync(readFileSync(join(next, rendererChunk))).length;
report(
  gzipped <= chunkBudgetBytes,
  `renderer chunk ${rendererChunk}: ${kB(gzipped)} gzipped (budget ${kB(chunkBudgetBytes)})`,
);

const manifests = walk(join(next, "server/app")).filter((file) =>
  /page_client-reference-manifest\.js$/.test(file),
);
for (const file of manifests) {
  for (const [route, manifest] of parseClientReferenceManifest(readFileSync(file, "utf8"))) {
    const firstLoad = firstLoadChunks(shared, manifest);
    if (route === "/(public)/page") {
      // Proves the first-load set is real: For You loads the rig layer up front.
      const holdsLayer = [...firstLoad].some((chunk) =>
        readFileSync(join(next, chunk), "utf8").includes(layerSignature),
      );
      report(holdsLayer, `${route}: first-load JS holds the rig layer, which imports the renderer lazily`);
    }
    const firstLoadBytes = [...firstLoad].reduce(
      (sum, chunk) => sum + gzipSync(readFileSync(join(next, chunk))).length,
      0,
    );
    report(
      !firstLoad.has(rendererChunk),
      `${route}: first-load JS ${kB(firstLoadBytes)} gzipped, ${
        firstLoad.has(rendererChunk) ? "includes" : "excludes"
      } the renderer`,
    );
  }
}

process.exit(failed ? 1 : 0);
