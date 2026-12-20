/** Pure parts of the rig chunk budget check. See scripts/rig-budget.ts. */

/**
 * The renderer chunk's budget from the light rig 3 spec: 13 kB gzipped, up from
 * 12 kB. Round three's energy changes and the LED wall don't fit under 12 kB,
 * and the chunk loads lazily after the page is interactive.
 */
export const chunkBudgetBytes = 13 * 1024;

type ClientReferenceManifest = {
  clientModules?: Record<string, { chunks?: readonly string[]; async?: boolean }>;
  entryJSFiles?: Record<string, readonly string[]>;
};

/** Strips the leading `/_next/` so every path reads `static/chunks/…`. */
function normalize(path: string) {
  return path.replace(/^\/?_next\//, "").replace(/^\//, "");
}

/**
 * Parses a `*_client-reference-manifest.js` file. Next writes it as one or more
 * `globalThis.__RSC_MANIFEST["<route>"] = {…};` assignments.
 */
export function parseClientReferenceManifest(manifestText: string) {
  const routes = new Map<string, ClientReferenceManifest>();
  const assignment = /__RSC_MANIFEST\[("(?:[^"\\]|\\.)*")\]\s*=\s*/g;
  let match: RegExpExecArray | null;
  while ((match = assignment.exec(manifestText)) !== null) {
    const start = assignment.lastIndex;
    const end = jsonObjectEnd(manifestText, start);
    routes.set(JSON.parse(match[1]) as string, JSON.parse(manifestText.slice(start, end)));
    assignment.lastIndex = end;
  }
  return routes;
}

/** Index just past the JSON object that starts at `start`. */
function jsonObjectEnd(text: string, start: number) {
  let depth = 0;
  let inString = false;
  for (let i = start; i < text.length; i += 1) {
    const char = text[i];
    if (inString) {
      if (char === "\\") i += 1;
      else if (char === '"') inString = false;
    } else if (char === '"') inString = true;
    else if (char === "{") depth += 1;
    else if (char === "}" && --depth === 0) return i + 1;
  }
  throw new Error("Unterminated object in client reference manifest");
}

/**
 * The JS a route loads before it is interactive: the root main files every
 * route shares, the route's layout and page entries, and the chunks of every
 * client module it loads synchronously. Async chunks (dynamic `import()`) are
 * left out, which is where the renderer must be.
 */
export function firstLoadChunks(
  rootMainFiles: readonly string[],
  manifest: ClientReferenceManifest,
) {
  const files = new Set(rootMainFiles.map(normalize));
  for (const entry of Object.values(manifest.entryJSFiles ?? {})) {
    for (const file of entry) files.add(normalize(file));
  }
  for (const clientModule of Object.values(manifest.clientModules ?? {})) {
    if (clientModule.async) continue;
    for (const file of clientModule.chunks ?? []) files.add(normalize(file));
  }
  return files;
}
