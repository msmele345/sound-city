import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { AnchorHTMLAttributes, ReactNode } from "react";

import { PublicShell } from "../public-shell";
import { rigStateAt } from "./program";
import type { RigFrame, WebglRenderer } from "./webgl-renderer";

vi.mock("next/link", () => ({
  default: function NextLink({
    href,
    children,
    ...props
  }: AnchorHTMLAttributes<HTMLAnchorElement> & {
    href: string;
    children?: ReactNode;
  }) {
    return (
      <a {...props} href={href}>
        {children}
      </a>
    );
  },
}));

// The renderer chunk is the seam: jsdom has no WebGL2, so the tests stand in a
// fake that records the frames the rig asks it to draw.
const chunk = vi.hoisted(() => ({ createWebglRenderer: vi.fn() }));

vi.mock("./webgl-renderer", () => ({
  createWebglRenderer: chunk.createWebglRenderer,
}));

const focusable = "a[href], button, input, select, textarea, [tabindex]";

function rigLayer() {
  return document.querySelector("[data-rig]")!;
}

function canvas() {
  return rigLayer().querySelector("canvas");
}

function flySpace() {
  return document.querySelector('[data-rig-zone="open"]');
}

function rect(left: number, top: number, right: number, bottom: number) {
  return {
    left,
    top,
    right,
    bottom,
    x: left,
    y: top,
    width: right - left,
    height: bottom - top,
    toJSON: () => ({}),
  } as DOMRect;
}

let renderer: WebglRenderer;
let drawn: RigFrame[];
let queue: Map<number, FrameRequestCallback>;
let nextHandle: number;
let rafCalls: number;
let clockMs: number;
let reducedMotion: {
  matches: boolean;
  set: (value: boolean) => void;
};

/** Run the animation frames that are due, at `t` ms, and let React settle. */
async function runFrame(t: number) {
  await act(async () => {
    const due = [...queue.values()];
    queue.clear();
    for (const callback of due) callback(t);
  });
}

async function flushRealtimeFrames(times = 3, stepMs = 50) {
  for (let i = 0; i < times; i += 1) {
    await runFrame(clockMs);
    clockMs += stepMs;
  }
}

function setVisibility(state: "visible" | "hidden") {
  Object.defineProperty(document, "visibilityState", {
    value: state,
    configurable: true,
  });
  act(() => {
    document.dispatchEvent(new Event("visibilitychange"));
  });
}

function stubMatchMedia(initial = false) {
  let matches = initial;
  const listeners = new Set<(event: MediaQueryListEvent) => void>();
  vi.stubGlobal("matchMedia", (query: string) => ({
    get matches() {
      return query.includes("prefers-reduced-motion") ? matches : false;
    },
    media: query,
    addEventListener: (_type: string, listener: (event: MediaQueryListEvent) => void) => {
      if (query.includes("prefers-reduced-motion")) listeners.add(listener);
    },
    removeEventListener: (_type: string, listener: (event: MediaQueryListEvent) => void) => {
      listeners.delete(listener);
    },
  }));
  return {
    get matches() {
      return matches;
    },
    set(next: boolean) {
      matches = next;
      act(() => {
        for (const listener of listeners) {
          listener({ matches: next } as MediaQueryListEvent);
        }
      });
    },
  };
}

function renderShell() {
  return render(
    <PublicShell>
      <p>View</p>
    </PublicShell>,
  );
}

async function renderWithWebgl() {
  const view = renderShell();
  await waitFor(() => expect(rigLayer()).toHaveAttribute("data-rig", "webgl"));
  return view;
}

beforeEach(() => {
  drawn = [];
  renderer = {
    draw: vi.fn((frame: RigFrame) => {
      drawn.push(frame);
    }),
    restore: vi.fn(() => true),
    dispose: vi.fn(),
  };
  chunk.createWebglRenderer.mockReset().mockReturnValue(renderer);
  queue = new Map();
  nextHandle = 0;
  rafCalls = 0;
  clockMs = 0;
  vi.stubGlobal("requestAnimationFrame", (callback: FrameRequestCallback) => {
    rafCalls += 1;
    queue.set(++nextHandle, callback);
    return nextHandle;
  });
  vi.stubGlobal("cancelAnimationFrame", (handle: number) => {
    queue.delete(handle);
  });
  vi.stubGlobal("WebGL2RenderingContext", class {});
  reducedMotion = stubMatchMedia(false);
  Object.defineProperty(document, "visibilityState", {
    value: "visible",
    configurable: true,
  });
  localStorage.clear();
  global.fetch = vi.fn().mockReturnValue(new Promise(() => {}));
  window.history.replaceState(null, "", "/?rig-at=90");
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("rig renderer choice", () => {
  it("draws the CSS still, and never loads the renderer, where there is no WebGL2", async () => {
    vi.unstubAllGlobals();

    renderShell();

    await waitFor(() => expect(rigLayer()).toHaveAttribute("data-rig", "still"));
    expect(canvas()).not.toBeInTheDocument();
    expect(chunk.createWebglRenderer).not.toHaveBeenCalled();
  });

  it("draws with WebGL once the renderer loads, behind an interface assistive technology never reaches", async () => {
    await renderWithWebgl();

    for (const element of [flySpace(), rigLayer(), canvas()]) {
      expect(element).toBeInTheDocument();
      expect(element!.closest("[aria-hidden=true]")).not.toBeNull();
      expect(element).not.toHaveAttribute("tabindex");
      expect(element!.querySelectorAll(focusable)).toHaveLength(0);
    }
    expect(rigLayer()).toHaveAttribute("data-look", "red-room");
    expect(rigLayer()).toHaveAttribute("data-rig-mode", "show");
  });

  it("holds the dark room, with no light, while the renderer loads", () => {
    renderShell();

    expect(rigLayer()).toHaveAttribute("data-rig", "pending");
    expect(rigLayer().textContent).toBe("");
  });

  it("falls back to the still, silently, when WebGL2 will not start", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    chunk.createWebglRenderer.mockReturnValue(null);

    renderShell();

    await waitFor(() => expect(rigLayer()).toHaveAttribute("data-rig", "still"));
    expect(error).not.toHaveBeenCalled();
  });
});

describe("context loss", () => {
  it("hands over to the still when the context is lost, and takes back over when it is restored", async () => {
    await renderWithWebgl();
    const lost = new Event("webglcontextlost", { cancelable: true });

    act(() => {
      canvas()!.dispatchEvent(lost);
    });

    expect(lost.defaultPrevented).toBe(true);
    expect(rigLayer()).toHaveAttribute("data-rig", "still");

    act(() => {
      canvas()!.dispatchEvent(new Event("webglcontextrestored"));
    });

    expect(renderer.restore).toHaveBeenCalled();
    expect(rigLayer()).toHaveAttribute("data-rig", "webgl");
  });

  it("stays on the still when the context cannot be rebuilt", async () => {
    await renderWithWebgl();
    vi.mocked(renderer.restore).mockReturnValue(false);

    act(() => {
      canvas()!.dispatchEvent(new Event("webglcontextlost", { cancelable: true }));
      canvas()!.dispatchEvent(new Event("webglcontextrestored"));
    });

    expect(rigLayer()).toHaveAttribute("data-rig", "still");
  });

  it("stops drawing while the context is lost", async () => {
    await renderWithWebgl();
    act(() => {
      canvas()!.dispatchEvent(new Event("webglcontextlost", { cancelable: true }));
    });
    const before = drawn.length;

    act(() => {
      window.dispatchEvent(new Event("resize"));
    });
    await flushRealtimeFrames();

    expect(drawn).toHaveLength(before);
    expect(queue.size).toBe(0);
  });
});

describe("what the renderer is asked to draw", () => {
  it("draws the look the program pins, at the show's levels", async () => {
    await renderWithWebgl();
    await flushRealtimeFrames();

    const frame = drawn.at(-1)!;
    expect(frame.state.look.current).toBe("red-room");
    expect(frame.state.strips.level).toBeGreaterThan(0.5);
    expect(frame.state.room.backWallLevel).toBeGreaterThan(0.5);
    expect(frame.state.heads).toHaveLength(16);
    // 48 bars into the phrase: the base heads are lit and the rest have joined or left with the arc.
    for (const head of [0, 2, 5, 7, 8, 10, 13, 15]) {
      expect(frame.state.heads[head]!.intensity, `head ${head}`).toBeGreaterThan(0.5);
    }
    expect(frame.state.arc).toBeGreaterThan(0.5);
    expect(frame.state.rows.every((row) => row.lenses.every((lens) => lens > 0))).toBe(true);
    expect(frame.state.rows.every((row) => row.batten * row.level > 0)).toBe(true);
  });

  it("parks house lights directly when Lights was stored off, with no animation loop", async () => {
    localStorage.setItem("sound-city.lights.v1", "off");
    await renderWithWebgl();

    expect(rigLayer()).toHaveAttribute("data-rig-mode", "house");
    expect(rafCalls).toBe(0);
    expect(queue.size).toBe(0);
    expect(drawn).toHaveLength(1);
    const { state, master } = drawn[0]!;
    expect(state.structure.level).toBe(0.15);
    expect(state.strips.level).toBe(0);
    expect(state.room.backWallLevel).toBe(0);
    expect(state.rows.every((row) => row.level === 0)).toBe(true);
    expect(state.heads.every((head) => head.intensity === 0)).toBe(true);
    expect(state.rows.every((row) => row.lenses.every((lens) => lens === 0))).toBe(true);
    expect(state.rows.every((row) => row.batten === 0)).toBe(true);
    expect(state.haze.density).toBe(0);
    expect(master).toBe(1);
  });

  it("keeps the same layer and canvas when Lights toggles, so no new GL context is made", async () => {
    const user = userEvent.setup({ delay: null });
    await renderWithWebgl();
    const layer = rigLayer();
    const surface = canvas();

    await user.click(screen.getByRole("button", { name: "Lights" }));
    await user.click(screen.getByRole("button", { name: "Lights" }));

    expect(rigLayer()).toBe(layer);
    expect(canvas()).toBe(surface);
    expect(chunk.createWebglRenderer).toHaveBeenCalledTimes(1);
  });

  it("measures the content column, wordmark and stripe zones as the page lays them out", async () => {
    renderShell();
    const column = document.querySelector("[data-rig-column]") as HTMLElement;
    column.style.padding = "32px 48px";
    column.getBoundingClientRect = () => rect(100, 0, 1340, 2000);
    const wordmark = document.querySelector('[data-rig-zone="wordmark"]')!;
    wordmark.getBoundingClientRect = () => rect(148, 300, 900, 420);
    const stripe = document.querySelector('[data-rig-zone="stripe"]')!;
    stripe.getBoundingClientRect = () => rect(148, 460, 1292, 468);
    flySpace()!.getBoundingClientRect = () => rect(148, 0, 1292, 260);
    await waitFor(() => expect(rigLayer()).toHaveAttribute("data-rig", "webgl"));
    await flushRealtimeFrames();

    const { zones } = drawn.at(-1)!;
    expect(zones.column).toEqual({ left: 148, top: 32, right: 1292, bottom: 1968 });
    expect(zones.wordmark).toEqual({ left: 148, top: 300, right: 900, bottom: 420 });
    expect(zones.stripe).toEqual({ left: 148, top: 460, right: 1292, bottom: 468 });
    expect(zones.flyBottom).toBe(260);
  });

  it("sizes the backing store at 0.4 × the device pixel ratio", async () => {
    vi.stubGlobal("innerWidth", 1440);
    vi.stubGlobal("innerHeight", 900);
    vi.stubGlobal("devicePixelRatio", 2);
    await renderWithWebgl();
    await flushRealtimeFrames();

    expect(canvas()).toHaveProperty("width", 1152);
    expect(canvas()).toHaveProperty("height", 720);
    const frame = drawn.at(-1)!;
    expect(frame.viewport).toEqual({ width: 1440, height: 900 });
    expect(frame.scale).toBe(0.8);
  });

  it("redraws when the page moves under it, and skips redundant draws when pinned and settled", async () => {
    await renderWithWebgl();
    await runFrame(0);
    await runFrame(2500);
    const settled = drawn.length;

    await runFrame(2600);
    await runFrame(2700);
    await runFrame(2800);
    expect(drawn).toHaveLength(settled);

    flySpace()!.getBoundingClientRect = () => rect(0, 0, 100, 120);
    await runFrame(2900);

    expect(drawn.length).toBeGreaterThan(settled);
    expect(drawn.at(-1)!.zones.flyBottom).toBe(120);
  });
});

describe("moving show loop, hidden tab, and reduced motion", () => {
  it("caps rendering at 30 fps even when animation frames arrive at 60 Hz", async () => {
    let now = 10_000;
    vi.spyOn(Date, "now").mockImplementation(() => now);
    window.history.replaceState(null, "", "/");

    await renderWithWebgl();
    drawn.length = 0;

    // Drive 60 frames over 1 second (~16.67 ms apart).
    for (let i = 0; i < 60; i += 1) {
      const t = (i * 1000) / 60;
      now = 10_000 + t;
      await runFrame(t);
    }

    expect(drawn.length).toBeLessThanOrEqual(30);
    expect(drawn.length).toBeGreaterThanOrEqual(20);
    // Live broadcast time actually moved the haze across the second.
    expect(drawn.at(-1)!.state.haze.nearDrift).not.toBe(drawn[0]!.state.haze.nearDrift);
    expect(drawn.at(-1)!.state.haze.farDrift).not.toBe(drawn[0]!.state.haze.farDrift);
  });

  it("stops rendering when the tab is hidden and jumps to current broadcast time on return", async () => {
    let now = 90_000; // Red room
    vi.spyOn(Date, "now").mockImplementation(() => now);
    window.history.replaceState(null, "", "/");

    await renderWithWebgl();
    await runFrame(0);
    await runFrame(2500);
    expect(drawn.at(-1)!.state.look.current).toBe("red-room");
    expect(drawn.at(-1)!.master).toBe(1);

    setVisibility("hidden");
    expect(queue.size).toBe(0);
    const countWhenHidden = drawn.length;

    // 5 minutes pass while hidden — well into Violet haze.
    now += 5 * 60_000;
    await runFrame(242_500);
    expect(drawn).toHaveLength(countWhenHidden);

    setVisibility("visible");
    expect(queue.size).toBeGreaterThan(0);
    await runFrame(242_600);

    const resumed = drawn.at(-1)!;
    expect(resumed.state.look.current).toBe("violet-haze");
    expect(resumed.master).toBe(1);
    expect(rigLayer()).toHaveAttribute("data-look", "violet-haze");
  });

  it("draws one still frame with no animation frame loop under reduced motion", async () => {
    const now = 400_000; // Violet haze
    vi.spyOn(Date, "now").mockImplementation(() => now);
    window.history.replaceState(null, "", "/");
    reducedMotion = stubMatchMedia(true);

    await renderWithWebgl();

    expect(rafCalls).toBe(0);
    expect(queue.size).toBe(0);
    expect(drawn).toHaveLength(1);
    const frame = drawn[0]!;
    expect(frame.master).toBe(1);
    expect(frame.state.look.current).toBe("violet-haze");
    expect(frame.state.look.change).toBe(0);
    expect(frame.state.strips.level).toBe(1);
    expect(frame.state.room.backWallLevel).toBe(1);
    expect(frame.state.rows.every((row) => row.batten === 1)).toBe(true);
    expect(frame.state.haze).toEqual({ density: 1, nearDrift: 0, farDrift: 0 });
    expect(frame.state.heads.every((head) => head.intensity === 1)).toBe(true);
    // The converge pose at full phrase arc: every beam gathered toward the wordmark, nothing moving.
    expect(frame.state.heads.every((head) => head.converge === 1)).toBe(true);
    expect(frame.state.arc).toBe(1);
    expect(frame.state.rows.every((row) => row.lenses.every((lens) => lens === 1))).toBe(true);
    expect(rigLayer()).toHaveAttribute("data-rig-mode", "still");

    // Scrolling updates zone measurements without starting a loop.
    flySpace()!.getBoundingClientRect = () => rect(0, 0, 100, 120);
    act(() => {
      window.dispatchEvent(new Event("scroll"));
    });
    expect(rafCalls).toBe(0);
    expect(drawn.at(-1)!.zones.flyBottom).toBe(120);
  });

  it("holds the look at mount time with no dark change when the broadcast moves on under reduced motion", async () => {
    // 175 s: Red room, 10 s before its window ends and mid way through its rolling dark change.
    const mountedAt = 175_000;
    let now = mountedAt;
    vi.spyOn(Date, "now").mockImplementation(() => now);
    window.history.replaceState(null, "", "/");
    reducedMotion = stubMatchMedia(true);

    await renderWithWebgl();
    const atMount = drawn.at(-1)!;
    expect(atMount.state.look.current).toBe("red-room");
    expect(atMount.state.rows.every((row) => row.level === 1)).toBe(true);

    // The broadcast crosses into Cyan cut and on into Violet haze while the page sits open.
    for (const later of [mountedAt + 10_000, mountedAt + 200_000]) {
      now = later;
      flySpace()!.getBoundingClientRect = () => rect(0, 0, 100, later / 1000);
      act(() => {
        window.dispatchEvent(new Event("scroll"));
      });
      const frame = drawn.at(-1)!;
      expect(frame.zones.flyBottom).toBe(later / 1000);
      expect(rigLayer()).toHaveAttribute("data-rig-mode", "still");
      expect(frame.state.look.current).toBe("red-room");
      expect(frame.state.look.change).toBe(0);
      expect(frame.state.rows.every((row) => row.level === 1)).toBe(true);
      expect(frame.state).toEqual(rigStateAt(mountedAt, "still"));
    }
    expect(rafCalls).toBe(0);
  });

  it("reacts live when reduced motion turns on and off while the page is open", async () => {
    let now = 90_000;
    vi.spyOn(Date, "now").mockImplementation(() => now);
    window.history.replaceState(null, "", "/");

    await renderWithWebgl();
    await runFrame(0);
    await runFrame(2500);
    expect(queue.size).toBeGreaterThan(0);

    // Turn reduce motion ON while running: loop stops immediately and renders a still frame.
    reducedMotion.set(true);
    expect(queue.size).toBe(0);
    expect(rigLayer()).toHaveAttribute("data-rig-mode", "still");
    expect(drawn.at(-1)!.state.strips.level).toBe(1);
    expect(drawn.at(-1)!.state.haze.nearDrift).toBe(0);
    expect(drawn.at(-1)!.state.haze.farDrift).toBe(0);

    // Turn reduce motion OFF: moving loop resumes immediately, already lit.
    now += 5000;
    reducedMotion.set(false);
    expect(rigLayer()).toHaveAttribute("data-rig-mode", "show");
    expect(queue.size).toBeGreaterThan(0);
    await runFrame(7500);
    expect(drawn.at(-1)!.master).toBe(1);
    expect(drawn.at(-1)!.state.haze.nearDrift).toBeGreaterThan(0);
    expect(drawn.at(-1)!.state.haze.farDrift).toBeGreaterThan(0);
  });
});

describe("arrival and Lights easing", () => {
  it("rises out of the dark room over 2.4 seconds, and never dips", async () => {
    await renderWithWebgl();
    const times = [0, 300, 600, 1200, 1800, 2400, 3000];
    for (const t of times) await runFrame(t);

    const masters = drawn.map((frame) => frame.master);
    expect(masters[0]).toBe(0);
    expect(masters.at(-1)).toBe(1);
    expect(masters.some((master) => master > 0 && master < 1)).toBe(true);
    expect(masters).toEqual([...masters].sort((a, b) => a - b));
  });

  it("eases Lights off to house lights over 1 s, renders one parked frame, and stops the loop", async () => {
    const user = userEvent.setup({ delay: null });
    await renderWithWebgl();
    await runFrame(0);
    await runFrame(2400);
    const fullShow = drawn.at(-1)!;
    drawn.length = 0;

    await user.click(screen.getByRole("button", { name: "Lights" }));
    expect(rigLayer()).toHaveAttribute("data-rig-mode", "house");

    for (const t of [3000, 3250, 3500, 3750, 4000]) {
      await runFrame(t);
    }

    // Intermediate frames eased down smoothly between full show and house lights.
    const stripLight = drawn.map(
      (f) => f.state.rows[0]!.level * f.state.strips.level + f.state.structure.level,
    );
    const fullStripLight =
      fullShow.state.rows[0]!.level * fullShow.state.strips.level +
      fullShow.state.structure.level;
    expect(stripLight.some((v) => v > 0.15 && v < fullStripLight)).toBe(true);
    expect(stripLight).toEqual([...stripLight].sort((a, b) => b - a));

    // Final parked frame is exact house lights, and the animation loop is stopped.
    const parked = drawn.at(-1)!;
    expect(parked.master).toBe(1);
    expect(parked.state.structure.level).toBe(0.15);
    expect(parked.state.strips.level).toBe(0);
    expect(parked.state.room.backWallLevel).toBe(0);
    expect(parked.state.rows.every((row) => row.batten === 0)).toBe(true);
    expect(parked.state.heads.every((head) => head.intensity === 0)).toBe(true);
    expect(parked.state.rows.every((row) => row.lenses.every((lens) => lens === 0))).toBe(true);
    expect(parked.state.haze.density).toBe(0);
    expect(queue.size).toBe(0);
  });

  it("fades the show smoothly back up from house lights when Lights comes back on", async () => {
    const user = userEvent.setup({ delay: null });
    await renderWithWebgl();
    await runFrame(0);
    await runFrame(2400);

    await user.click(screen.getByRole("button", { name: "Lights" }));
    await runFrame(3000);
    await runFrame(4000);
    expect(queue.size).toBe(0);
    drawn.length = 0;

    await user.click(screen.getByRole("button", { name: "Lights" }));
    expect(rigLayer()).toHaveAttribute("data-rig-mode", "show");
    expect(queue.size).toBeGreaterThan(0);

    for (const t of [5000, 5600, 6200, 7400]) {
      await runFrame(t);
    }

    const beamLevels = drawn.map((f) => f.state.heads[0]!.intensity);
    const stripLight = drawn.map(
      (f) => f.state.rows[0]!.level * f.state.strips.level + f.state.structure.level,
    );
    expect(beamLevels[0]).toBe(0);
    expect(beamLevels.some((v) => v > 0 && v < beamLevels.at(-1)!)).toBe(true);
    expect(beamLevels).toEqual([...beamLevels].sort((a, b) => a - b));
    // Structure light never dips below house lights (0.15) when fading back up.
    expect(Math.min(...stripLight)).toBeGreaterThanOrEqual(0.15);
    expect(stripLight.at(-1)!).toBeGreaterThan(0.5);
  });

  it("eases monotonically down without surging when Lights turns off mid-arrival", async () => {
    const user = userEvent.setup({ delay: null });
    await renderWithWebgl();
    // Advance only slightly into arrival so master is well below 0.5.
    await runFrame(0);
    await runFrame(200);
    const midArrival = drawn.at(-1)!;
    expect(midArrival.master).toBeGreaterThan(0);
    expect(midArrival.master).toBeLessThan(0.4);
    const startBeam = midArrival.state.heads[0]!.intensity * midArrival.master;
    drawn.length = 0;

    await user.click(screen.getByRole("button", { name: "Lights" }));
    for (const t of [300, 500, 700, 900, 1100, 1300]) {
      await runFrame(t);
    }

    const effectiveBeams = drawn.map((f) => f.state.heads[0]!.intensity * f.master);
    expect(effectiveBeams[0]).toBeCloseTo(startBeam, 6);
    expect(effectiveBeams.at(-1)).toBe(0);
    // Strictly non-increasing: never surges upward before dropping to 0.
    for (let i = 1; i < effectiveBeams.length; i += 1) {
      expect(effectiveBeams[i]!).toBeLessThanOrEqual(effectiveBeams[i - 1]! + 1e-9);
    }
    expect(queue.size).toBe(0);
  });

  it("does not replay the Lights-on fade if the tab was hidden until after it elapsed", async () => {
    const user = userEvent.setup({ delay: null });
    let now = 90_000;
    vi.spyOn(Date, "now").mockImplementation(() => now);
    window.history.replaceState(null, "", "/");

    await renderWithWebgl();
    await runFrame(0);
    await runFrame(2400);
    await user.click(screen.getByRole("button", { name: "Lights" }));
    await runFrame(3000);
    await runFrame(4000);
    expect(queue.size).toBe(0);

    // Click Lights on, then hide the tab before the first animation frame runs.
    await user.click(screen.getByRole("button", { name: "Lights" }));
    setVisibility("hidden");
    expect(queue.size).toBe(0);
    drawn.length = 0;

    // 10 seconds pass while hidden (longer than the 2.4 s fade).
    now += 10_000;
    setVisibility("visible");
    await runFrame(14_000);

    const resumed = drawn.at(-1)!;
    expect(resumed.master).toBe(1);
    expect(resumed.state.heads[0]!.intensity).toBeGreaterThan(0.8);
  });

  it("switches Lights off and back on in one step with no animation loop under reduced motion", async () => {
    const user = userEvent.setup({ delay: null });
    reducedMotion = stubMatchMedia(true);
    await renderWithWebgl();
    expect(rafCalls).toBe(0);
    expect(drawn).toHaveLength(1);

    await user.click(screen.getByRole("button", { name: "Lights" }));
    expect(rafCalls).toBe(0);
    expect(queue.size).toBe(0);
    expect(drawn.at(-1)!.state.structure.level).toBe(0.15);
    expect(drawn.at(-1)!.state.strips.level).toBe(0);
    expect(drawn.at(-1)!.state.heads.every((head) => head.intensity === 0)).toBe(true);
    expect(drawn.at(-1)!.state.rows.every((row) => row.lenses.every((lens) => lens === 0))).toBe(true);
    expect(drawn.at(-1)!.state.haze.density).toBe(0);

    await user.click(screen.getByRole("button", { name: "Lights" }));
    expect(rafCalls).toBe(0);
    expect(queue.size).toBe(0);
    expect(drawn.at(-1)!.state.structure.level).toBe(0);
    expect(drawn.at(-1)!.state.strips.level).toBe(1);
    expect(drawn.at(-1)!.state.heads.every((head) => head.intensity === 1)).toBe(true);
    expect(drawn.at(-1)!.state.rows.every((row) => row.lenses.every((lens) => lens === 1))).toBe(true);
  });
});

describe("leaving For You", () => {
  it("lets the renderer go and stops the loop when the rig comes down", async () => {
    const view = await renderWithWebgl();
    await flushRealtimeFrames();

    view.unmount();

    expect(renderer.dispose).toHaveBeenCalled();
    expect(queue.size).toBe(0);
  });

  it("lets a renderer that arrives after the rig has gone go at once", async () => {
    const view = renderShell();
    view.unmount();

    await act(async () => {
      await Promise.resolve();
    });

    expect(chunk.createWebglRenderer).not.toHaveBeenCalled();
  });
});

/** A stand-in IntersectionObserver that records what the rig watches and lets a test move it on or off screen. */
function stubStage() {
  const observed = new Set<Element>();
  let callback: IntersectionObserverCallback = () => {};
  vi.stubGlobal(
    "IntersectionObserver",
    class {
      constructor(next: IntersectionObserverCallback) {
        callback = next;
      }
      observe(target: Element) {
        observed.add(target);
      }
      unobserve(target: Element) {
        observed.delete(target);
      }
      disconnect() {
        observed.clear();
      }
    },
  );
  return {
    set(target: Element | null, isIntersecting: boolean) {
      if (!target || !observed.has(target)) {
        throw new Error("the rig is not watching that element");
      }
      act(() => {
        callback(
          [{ target, isIntersecting } as IntersectionObserverEntry],
          {} as IntersectionObserver,
        );
      });
    },
  };
}

/** The live broadcast clock, which moves the show on every frame, unlike the pinned `rig-at` clock. */
function liveClock(startMs: number) {
  let now = startMs;
  vi.spyOn(Date, "now").mockImplementation(() => now);
  window.history.replaceState(null, "", "/");
  return {
    advance(ms: number) {
      now += ms;
    },
    /** Run frames 50 ms apart, moving the broadcast time with them. */
    async play(frames = 3) {
      for (let i = 0; i < frames; i += 1) {
        now += 50;
        await runFrame(clockMs);
        clockMs += 50;
      }
    },
  };
}

function masthead() {
  return document.getElementById("dashboard");
}

describe("phones", () => {
  beforeEach(() => {
    vi.stubGlobal("innerWidth", 375);
    vi.stubGlobal("innerHeight", 812);
    vi.stubGlobal("devicePixelRatio", 3);
  });

  it("renders below lg at 0.3 × the device pixel ratio", async () => {
    await renderWithWebgl();
    await flushRealtimeFrames();

    const frame = drawn.at(-1)!;
    expect(frame.scale).toBeCloseTo(0.3 * 3, 9);
    expect(canvas()!.width).toBe(Math.round(frame.viewport.width * (0.3 * 3)));
    expect(canvas()!.height).toBe(Math.round(frame.viewport.height * (0.3 * 3)));
  });

  it("keeps drawing while only the fly space has left, and stops drawing once the masthead has left too", async () => {
    const stage = stubStage();
    const broadcast = liveClock(90_000);
    await renderWithWebgl();
    stage.set(flySpace(), true);
    stage.set(masthead(), true);
    await broadcast.play();

    stage.set(flySpace(), false);
    const whileMastheadShows = drawn.length;
    await broadcast.play();
    expect(drawn.length).toBeGreaterThan(whileMastheadShows);
    expect(queue.size).toBeGreaterThan(0);

    stage.set(masthead(), false);
    expect(queue.size).toBe(0);
    const whenStageLeft = drawn.length;
    await broadcast.play(5);

    expect(drawn).toHaveLength(whenStageLeft);
    expect(queue.size).toBe(0);
  });

  it("leaves the floor as the page now lies, not the lit top of the page, when the stage leaves", async () => {
    const stage = stubStage();
    const broadcast = liveClock(90_000);
    await renderWithWebgl();
    flySpace()!.getBoundingClientRect = () => rect(0, 0, 375, 180);
    stage.set(flySpace(), true);
    stage.set(masthead(), true);
    await broadcast.play();
    expect(drawn.at(-1)!.zones.flyBottom).toBe(180);

    // A jump straight into the feed: the stage leaves before another frame runs.
    flySpace()!.getBoundingClientRect = () => rect(0, -2400, 375, -2220);
    stage.set(flySpace(), false);
    stage.set(masthead(), false);
    const whenStageLeft = drawn.length;
    await broadcast.play(5);

    expect(drawn.at(-1)!.zones.flyBottom).toBe(-2220);
    expect(drawn).toHaveLength(whenStageLeft);
  });

  it("redraws the floor once when the window resizes while the stage is away, then stays still", async () => {
    const stage = stubStage();
    const broadcast = liveClock(90_000);
    await renderWithWebgl();
    stage.set(flySpace(), true);
    stage.set(masthead(), true);
    await broadcast.play();
    stage.set(flySpace(), false);
    stage.set(masthead(), false);
    const whenStageLeft = drawn.length;

    vi.stubGlobal("innerWidth", 812);
    vi.stubGlobal("innerHeight", 375);
    act(() => {
      window.dispatchEvent(new Event("resize"));
    });
    await broadcast.play(5);

    expect(drawn).toHaveLength(whenStageLeft + 1);
    expect(drawn.at(-1)!.viewport).toEqual({ width: 812, height: 375 });
    expect(queue.size).toBe(0);
  });

  it("resumes at the current broadcast time when the masthead comes back", async () => {
    const stage = stubStage();
    const broadcast = liveClock(90_000); // Red room
    await renderWithWebgl();
    stage.set(flySpace(), true);
    stage.set(masthead(), true);
    await runFrame(0);
    await runFrame(2500);
    expect(drawn.at(-1)!.state.look.current).toBe("red-room");
    expect(drawn.at(-1)!.master).toBe(1);

    stage.set(flySpace(), false);
    stage.set(masthead(), false);
    const whenStageLeft = drawn.length;

    // 5 minutes pass while the stage is away, well into Violet haze.
    broadcast.advance(5 * 60_000);
    await runFrame(242_500);
    expect(drawn).toHaveLength(whenStageLeft);

    stage.set(masthead(), true);
    expect(queue.size).toBeGreaterThan(0);
    await runFrame(242_600);

    const resumed = drawn.at(-1)!;
    expect(resumed.state.look.current).toBe("violet-haze");
    expect(resumed.master).toBe(1);
  });

  it.each([
    [
      "reduced motion",
      () => {
        reducedMotion = stubMatchMedia(true);
      },
    ],
    [
      "Lights stored off",
      () => {
        localStorage.setItem("sound-city.lights.v1", "off");
      },
    ],
  ])("draws nothing when the feed scrolls while the stage is away, under %s, until the stage is back", async (_name, arrange) => {
    arrange();
    const stage = stubStage();
    await renderWithWebgl();
    stage.set(flySpace(), true);
    stage.set(masthead(), true);
    stage.set(flySpace(), false);
    stage.set(masthead(), false);
    const whenStageLeft = drawn.length;

    flySpace()!.getBoundingClientRect = () => rect(0, -400, 100, -120);
    act(() => {
      window.dispatchEvent(new Event("scroll"));
    });

    expect(drawn).toHaveLength(whenStageLeft);
    expect(queue.size).toBe(0);

    stage.set(masthead(), true);

    expect(drawn.length).toBeGreaterThan(whenStageLeft);
    expect(drawn.at(-1)!.zones.flyBottom).toBe(-120);
  });

  it("keeps rendering at lg and up when the stage leaves the viewport, since the gutters stay lit", async () => {
    vi.stubGlobal("innerWidth", 1440);
    vi.stubGlobal("innerHeight", 900);
    vi.stubGlobal("devicePixelRatio", 2);
    const stage = stubStage();
    const broadcast = liveClock(90_000);
    await renderWithWebgl();
    stage.set(flySpace(), true);
    stage.set(masthead(), true);
    await broadcast.play();

    stage.set(flySpace(), false);
    stage.set(masthead(), false);
    const whenStageLeft = drawn.length;
    await broadcast.play(5);

    expect(queue.size).toBeGreaterThan(0);
    expect(drawn.length).toBeGreaterThan(whenStageLeft);
  });

  it("picks rendering back up when the window widens past lg while the stage is away", async () => {
    const stage = stubStage();
    const broadcast = liveClock(90_000);
    await renderWithWebgl();
    stage.set(flySpace(), true);
    stage.set(masthead(), true);
    await broadcast.play();
    stage.set(flySpace(), false);
    stage.set(masthead(), false);
    expect(queue.size).toBe(0);
    const whenStageLeft = drawn.length;

    vi.stubGlobal("innerWidth", 1440);
    act(() => {
      window.dispatchEvent(new Event("resize"));
    });
    await broadcast.play(3);

    expect(queue.size).toBeGreaterThan(0);
    expect(drawn.length).toBeGreaterThan(whenStageLeft);
  });
});

/** The live broadcast clock at `startMs`, with `?rig-play` in the URL. `liveClock` resets the URL, so the query goes in after it. */
function playingFrom(startMs: number, query = "rig-play=375") {
  const broadcast = liveClock(startMs);
  window.history.replaceState(null, "", `/?${query}`);
  return broadcast;
}

describe("playing from a point with ?rig-play", () => {
  it("starts in that look and keeps playing in real time from there", async () => {
    const broadcast = playingFrom(90_000); // Red room on the broadcast clock
    await renderWithWebgl();
    await runFrame(0);
    await runFrame(2500);

    expect(rigLayer()).toHaveAttribute("data-look", "violet-haze");
    const first = drawn.at(-1)!;
    expect(first.state.look.current).toBe("violet-haze");
    expect(first.master).toBe(1);

    broadcast.advance(10_000);
    await runFrame(12_500);

    const later = drawn.at(-1)!;
    expect(later.state.look.current).toBe("violet-haze");
    expect(later.state.haze.nearDrift).not.toBe(first.state.haze.nearDrift);
    expect(later.state.haze.farDrift).not.toBe(first.state.haze.farDrift);
  });

  it("wraps from the end of the cycle to Red room after 705 seconds", async () => {
    const broadcast = playingFrom(90_000);
    await renderWithWebgl();
    await runFrame(0);
    await runFrame(2500);
    expect(rigLayer()).toHaveAttribute("data-look", "violet-haze");

    broadcast.advance(705_000);
    await runFrame(707_500);

    expect(drawn.at(-1)!.state.look.current).toBe("red-room");
    expect(rigLayer()).toHaveAttribute("data-look", "red-room");
  });

  it("freezes the frame at ?rig-at when both are given", async () => {
    const broadcast = playingFrom(500_000, "rig-at=90&rig-play=375");
    await renderWithWebgl();
    await runFrame(0);
    await runFrame(2500);

    expect(rigLayer()).toHaveAttribute("data-look", "red-room");
    const first = drawn.at(-1)!;
    expect(first.state.look.current).toBe("red-room");

    broadcast.advance(60_000);
    await runFrame(62_500);

    expect(drawn.at(-1)!.state).toEqual(first.state);
    expect(rigLayer()).toHaveAttribute("data-look", "red-room");
  });

  it("is ignored in a production build, where the broadcast clock rules", async () => {
    vi.stubEnv("NODE_ENV", "production");
    try {
      playingFrom(90_000); // Red room on the broadcast clock
      await renderWithWebgl();
      await runFrame(0);
      await runFrame(2500);

      expect(rigLayer()).toHaveAttribute("data-look", "red-room");
      expect(drawn.at(-1)!.state.look.current).toBe("red-room");
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it("draws one still frame of that look with no animation loop under reduced motion", async () => {
    const broadcast = playingFrom(90_000);
    reducedMotion = stubMatchMedia(true);

    await renderWithWebgl();

    expect(rafCalls).toBe(0);
    expect(queue.size).toBe(0);
    expect(drawn).toHaveLength(1);
    expect(rigLayer()).toHaveAttribute("data-rig-mode", "still");
    expect(drawn[0]!.state.look.current).toBe("violet-haze");
    expect(drawn[0]!.state).toEqual(rigStateAt(375_000, "still"));

    // The show does not move on while the page sits open.
    broadcast.advance(10 * 60_000);
    act(() => {
      window.dispatchEvent(new Event("scroll"));
    });
    expect(drawn.at(-1)!.state).toEqual(rigStateAt(375_000, "still"));
    expect(rafCalls).toBe(0);
  });

  it("parks house lights directly when Lights was stored off, with no animation loop", async () => {
    playingFrom(90_000);
    localStorage.setItem("sound-city.lights.v1", "off");

    await renderWithWebgl();

    expect(rigLayer()).toHaveAttribute("data-rig-mode", "house");
    expect(rafCalls).toBe(0);
    expect(queue.size).toBe(0);
    expect(drawn).toHaveLength(1);
    const { state, master } = drawn[0]!;
    expect(state.structure.level).toBe(0.15);
    expect(state.strips.level).toBe(0);
    expect(state.heads.every((head) => head.intensity === 0)).toBe(true);
    expect(state.haze.density).toBe(0);
    expect(master).toBe(1);
  });

  it("stops rendering when the tab is hidden and picks the show up where it has got to on return", async () => {
    const broadcast = playingFrom(90_000);
    await renderWithWebgl();
    await runFrame(0);
    await runFrame(2500);
    expect(drawn.at(-1)!.state.look.current).toBe("violet-haze");

    setVisibility("hidden");
    expect(queue.size).toBe(0);
    const countWhenHidden = drawn.length;

    // 5 minutes pass while hidden: 375 s + 300 s is 675 s, Green rig.
    broadcast.advance(5 * 60_000);
    await runFrame(242_500);
    expect(drawn).toHaveLength(countWhenHidden);

    setVisibility("visible");
    expect(queue.size).toBeGreaterThan(0);
    await runFrame(242_600);

    const resumed = drawn.at(-1)!;
    expect(resumed.state.look.current).toBe("green-rig");
    expect(resumed.master).toBe(1);
    expect(rigLayer()).toHaveAttribute("data-look", "green-rig");
  });

  describe("on a phone", () => {
    beforeEach(() => {
      vi.stubGlobal("innerWidth", 375);
      vi.stubGlobal("innerHeight", 812);
      vi.stubGlobal("devicePixelRatio", 3);
    });

    it("stops drawing when the stage scrolls away, and resumes where the show has got to when it is back", async () => {
      const stage = stubStage();
      const broadcast = playingFrom(90_000);
      await renderWithWebgl();
      stage.set(flySpace(), true);
      stage.set(masthead(), true);
      await runFrame(0);
      await runFrame(2500);
      expect(drawn.at(-1)!.state.look.current).toBe("violet-haze");

      stage.set(flySpace(), false);
      stage.set(masthead(), false);
      const whenStageLeft = drawn.length;
      expect(queue.size).toBe(0);

      // 5 minutes pass while the stage is away: 375 s + 300 s is 675 s, Green rig.
      broadcast.advance(5 * 60_000);
      await runFrame(242_500);
      expect(drawn).toHaveLength(whenStageLeft);

      stage.set(masthead(), true);
      expect(queue.size).toBeGreaterThan(0);
      await runFrame(242_600);

      expect(drawn.at(-1)!.state.look.current).toBe("green-rig");
      expect(drawn.at(-1)!.master).toBe(1);
    });
  });
});
