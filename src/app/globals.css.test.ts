import { readFile } from "node:fs/promises";
import path from "node:path";

import tailwindcss from "@tailwindcss/postcss";
import postcss, { type AtRule, type Node, type Rule } from "postcss";

const globalsCssPath = path.resolve(process.cwd(), "src/app/globals.css");

function enclosingLayerNames(rule: Rule): string[] {
  const layers: string[] = [];
  let parent: Node["parent"] = rule.parent;
  while (parent) {
    if (parent.type === "atrule" && (parent as AtRule).name === "layer") {
      layers.push((parent as AtRule).params.trim());
    }
    parent = parent.parent;
  }
  return layers;
}

describe("globals.css cascade layers", () => {
  it("keeps the bare anchor reset inside @layer base so link color and underline utilities win", async () => {
    const source = await readFile(globalsCssPath, "utf8");
    const result = await postcss([tailwindcss()]).process(source, {
      from: globalsCssPath,
    });

    const unlayeredAnchorOverrides: string[] = [];
    let hasBaseAnchorReset = false;
    let hasUnlayeredSkipLinkFocus = false;

    result.root.walkRules((rule) => {
      const layers = enclosingLayerNames(rule);
      const selectors = rule.selectors.map((selector) => selector.trim());

      if (selectors.includes("a")) {
        const declProps = new Set<string>();
        rule.walkDecls((decl) => {
          declProps.add(decl.prop);
        });

        if (layers.length === 0) {
          if (
            declProps.has("color") ||
            declProps.has("text-decoration") ||
            declProps.has("text-decoration-line")
          ) {
            unlayeredAnchorOverrides.push(rule.toString());
          }
        } else if (layers.includes("base")) {
          if (declProps.has("color") && declProps.has("text-decoration")) {
            hasBaseAnchorReset = true;
          }
        }
      }

      if (selectors.includes("a.sr-only:focus") && layers.length === 0) {
        hasUnlayeredSkipLinkFocus = true;
      }
    });

    expect(unlayeredAnchorOverrides).toEqual([]);
    expect(hasBaseAnchorReset).toBe(true);
    expect(hasUnlayeredSkipLinkFocus).toBe(true);
  });
});
