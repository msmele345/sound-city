/** A rectangle in CSS px, viewport coordinates. */
export type Rect = { left: number; top: number; right: number; bottom: number };

/**
 * Where the zones are right now, in CSS px, measured from the page. The
 * renderer lays fixtures out against these and applies each zone's ceiling.
 */
export type RigZones = {
  /** The content column's content box: its rect minus its padding. */
  column: Rect;
  /** The fly space's bottom edge, in viewport coordinates. */
  flyBottom: number;
  /** The fly space's bottom at scroll 0. Fixtures hang from it with no parallax. */
  stageBottom: number;
  wordmark: Rect;
  stripe: Rect;
  /** The body box, which the background gradient runs across. */
  body: { top: number; height: number };
};

/** Tailwind's `lg` breakpoint: the viewport width where the desktop rig takes over from the phone rig. */
export const lgMinWidthPx = 1024;

const emptyRect = (): Rect => ({ left: 0, top: 0, right: 0, bottom: 0 });

function rectOf(element: Element | null): Rect {
  if (!element) return emptyRect();
  const { left, top, right, bottom } = element.getBoundingClientRect();
  return { left, top, right, bottom };
}

function contentBox(element: Element | null): Rect {
  const rect = rectOf(element);
  if (!element) return rect;
  const style = getComputedStyle(element);
  const px = (value: string) => Number.parseFloat(value) || 0;
  return {
    left: rect.left + px(style.paddingLeft),
    top: rect.top + px(style.paddingTop),
    right: rect.right - px(style.paddingRight),
    bottom: rect.bottom - px(style.paddingBottom),
  };
}

/** Measure the marked zones. Cheap enough to run every frame. */
export function measureZones(doc: Document, scrollY: number): RigZones {
  const flyBottom = rectOf(doc.querySelector('[data-rig-zone="open"]')).bottom;
  const body = doc.body.getBoundingClientRect();
  return {
    column: contentBox(doc.querySelector("[data-rig-column]")),
    flyBottom,
    stageBottom: flyBottom + scrollY,
    wordmark: rectOf(doc.querySelector('[data-rig-zone="wordmark"]')),
    stripe: rectOf(doc.querySelector('[data-rig-zone="stripe"]')),
    body: { top: body.top, height: body.height },
  };
}

function rectsEqual(a: Rect, b: Rect) {
  return (
    a.left === b.left &&
    a.top === b.top &&
    a.right === b.right &&
    a.bottom === b.bottom
  );
}

/** True when nothing a frame depends on has moved. */
export function zonesEqual(a: RigZones, b: RigZones) {
  return (
    rectsEqual(a.column, b.column) &&
    rectsEqual(a.wordmark, b.wordmark) &&
    rectsEqual(a.stripe, b.stripe) &&
    a.flyBottom === b.flyBottom &&
    a.stageBottom === b.stageBottom &&
    a.body.top === b.body.top &&
    a.body.height === b.body.height
  );
}
