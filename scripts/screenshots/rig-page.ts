/** Page helpers shared by the rig's browser checks (`rig-ceilings.ts`, `rig-cycle.ts`). */
import type { Page } from "playwright";

import type { ZoneRects } from "./rig-ceilings-plan";

/** The zone rects, measured the way the renderer measures them. */
export function measureZoneRects(page: Page) {
  // Runs in the page: no named inner functions, which tsx would wrap in a helper the page lacks.
  return page.evaluate((): ZoneRects => {
    const selectors = ["[data-rig-column]", '[data-rig-zone="open"]', '[data-rig-zone="wordmark"]', '[data-rig-zone="stripe"]'];
    const [outer, fly, wordmark, stripe] = selectors.map((selector) => {
      const element = document.querySelector(selector);
      if (!element) return null;
      const { left, top, right, bottom } = element.getBoundingClientRect();
      return { left, top, right, bottom };
    });
    const style = getComputedStyle(document.querySelector("[data-rig-column]")!);
    return {
      viewport: { width: innerWidth, height: innerHeight },
      column: {
        left: outer!.left + parseFloat(style.paddingLeft),
        top: outer!.top + parseFloat(style.paddingTop),
        right: outer!.right - parseFloat(style.paddingRight),
        bottom: outer!.bottom - parseFloat(style.paddingBottom),
      },
      flyBottom: fly!.bottom,
      wordmark: wordmark ?? null,
      stripe: stripe ?? null,
    };
  });
}

/**
 * Hides the content column (and the Next.js dev badge) so a screenshot shows
 * only the rig. `visibility: hidden` keeps the layout, so the zone rects don't move.
 */
export function hideInterface(page: Page) {
  return page.addStyleTag({
    content: "[data-rig-column] { visibility: hidden !important; } nextjs-portal { display: none !important; }",
  });
}
