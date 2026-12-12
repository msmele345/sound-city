// @vitest-environment jsdom
import { measureZones, zonesEqual } from "./zones";

function box(
  html: string,
  rect: { left: number; top: number; right: number; bottom: number },
) {
  const holder = document.createElement("div");
  holder.innerHTML = html;
  const element = holder.firstElementChild as HTMLElement;
  element.getBoundingClientRect = () =>
    ({
      ...rect,
      x: rect.left,
      y: rect.top,
      width: rect.right - rect.left,
      height: rect.bottom - rect.top,
      toJSON: () => ({}),
    }) as DOMRect;
  document.body.append(element);
  return element;
}

afterEach(() => {
  document.body.replaceChildren();
});

describe("measureZones", () => {
  it("measures the column's content box, the fly space, the wordmark and the stripe", () => {
    box(
      '<div data-rig-column style="padding: 0 48px 0 48px"></div>',
      { left: 100, top: 0, right: 1340, bottom: 2000 },
    );
    box('<div data-rig-zone="open"></div>', {
      left: 148,
      top: 0,
      right: 1292,
      bottom: 260,
    });
    box('<h1 data-rig-zone="wordmark"></h1>', {
      left: 148,
      top: 300,
      right: 900,
      bottom: 420,
    });
    box('<div data-rig-zone="stripe"></div>', {
      left: 148,
      top: 460,
      right: 1292,
      bottom: 468,
    });
    document.body.getBoundingClientRect = () =>
      ({ top: -50, height: 2400 }) as DOMRect;

    const zones = measureZones(document, 50);

    expect(zones.column).toEqual({ left: 148, top: 0, right: 1292, bottom: 2000 });
    expect(zones.flyBottom).toBe(260);
    expect(zones.stageBottom).toBe(310);
    expect(zones.wordmark).toEqual({ left: 148, top: 300, right: 900, bottom: 420 });
    expect(zones.stripe).toEqual({ left: 148, top: 460, right: 1292, bottom: 468 });
    expect(zones.body).toEqual({ top: -50, height: 2400 });
  });

  it("insets the column by its vertical padding too", () => {
    box(
      '<div data-rig-column style="padding: 32px 20px"></div>',
      { left: 0, top: 10, right: 390, bottom: 1000 },
    );

    const { column } = measureZones(document, 0);

    expect(column).toEqual({ left: 20, top: 42, right: 370, bottom: 968 });
  });

  it("reports an empty rect for a zone that is not on the page", () => {
    const zones = measureZones(document, 0);

    expect(zones.wordmark).toEqual({ left: 0, top: 0, right: 0, bottom: 0 });
    expect(zones.stripe).toEqual({ left: 0, top: 0, right: 0, bottom: 0 });
    expect(zones.flyBottom).toBe(0);
  });
});

describe("zonesEqual", () => {
  it("is true for the same measurements and false when any moves", () => {
    const a = measureZones(document, 0);
    const b = measureZones(document, 0);
    expect(zonesEqual(a, b)).toBe(true);
    expect(zonesEqual(a, { ...b, flyBottom: 1 })).toBe(false);
    expect(
      zonesEqual(a, { ...b, wordmark: { ...b.wordmark, right: 2 } }),
    ).toBe(false);
  });
});
