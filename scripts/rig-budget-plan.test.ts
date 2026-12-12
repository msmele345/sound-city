import { firstLoadChunks, parseClientReferenceManifest } from "./rig-budget-plan";

const manifest = {
  clientModules: {
    "[project]/src/components/dashboard/public-shell.tsx": {
      chunks: ["/_next/static/chunks/shell.js"],
      async: false,
    },
    "[project]/src/components/dashboard/rig/webgl-renderer.ts": {
      chunks: ["/_next/static/chunks/renderer.js"],
      async: true,
    },
  },
  entryJSFiles: {
    "[project]/src/app/layout": ["static/chunks/layout.js"],
    "[project]/src/app/(public)/page": ["static/chunks/layout.js", "static/chunks/page.js"],
  },
};

describe("parseClientReferenceManifest", () => {
  it("reads every route the manifest file assigns, braces in strings included", () => {
    const tricky = { entryJSFiles: { "[project]/src/app/{odd}\"name": ["static/chunks/x.js"] } };
    const source = [
      "globalThis.__RSC_MANIFEST = globalThis.__RSC_MANIFEST || {};",
      `globalThis.__RSC_MANIFEST["/(public)/page"] = ${JSON.stringify(manifest)};`,
      `globalThis.__RSC_MANIFEST["/odd/page"] = ${JSON.stringify(tricky)};`,
    ].join("\n");

    const routes = parseClientReferenceManifest(source);

    expect([...routes.keys()]).toEqual(["/(public)/page", "/odd/page"]);
    expect(routes.get("/(public)/page")).toEqual(manifest);
    expect(routes.get("/odd/page")).toEqual(tricky);
  });
});

describe("firstLoadChunks", () => {
  it("holds the root main files, the route's entries, and its synchronous client chunks", () => {
    const files = firstLoadChunks(["static/chunks/main.js"], manifest);

    expect([...files].sort()).toEqual([
      "static/chunks/layout.js",
      "static/chunks/main.js",
      "static/chunks/page.js",
      "static/chunks/shell.js",
    ]);
  });

  it("leaves out chunks only a dynamic import loads", () => {
    expect(firstLoadChunks([], manifest).has("static/chunks/renderer.js")).toBe(false);
  });
});
