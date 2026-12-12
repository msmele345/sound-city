import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { AnchorHTMLAttributes, ReactNode } from "react";

import { PublicShell } from "../public-shell";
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

/** Run the animation frames that are due, at `t` ms, and let React settle. */
async function runFrame(t: number) {
  await act(async () => {
    const due = [...queue.values()];
    queue.clear();
    for (const callback of due) callback(t);
  });
}

async function flushRealtimeFrames(times = 3) {
  for (let i = 0; i < times; i++) await runFrame(0);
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
  vi.stubGlobal("requestAnimationFrame", (callback: FrameRequestCallback) => {
    queue.set(++nextHandle, callback);
    return nextHandle;
  });
  vi.stubGlobal("cancelAnimationFrame", (handle: number) => {
    queue.delete(handle);
  });
  vi.stubGlobal("WebGL2RenderingContext", class {});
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
    expect(frame.state.look.id).toBe("red-room");
    expect(frame.state.frame.intensity).toBe(1);
    expect(frame.state.beams.intensity).toBe(1);
  });

  it("draws house lights, whatever the program gives it, when Lights is off", async () => {
    const user = userEvent.setup({ delay: null });
    await renderWithWebgl();
    await flushRealtimeFrames();

    await user.click(screen.getByRole("button", { name: "Lights" }));
    await flushRealtimeFrames();

    expect(rigLayer()).toHaveAttribute("data-rig-mode", "house");
    const { state, master } = drawn.at(-1)!;
    expect(state.frame.intensity).toBe(0.15);
    expect(state.beams.intensity).toBe(0);
    expect(state.bars.intensity).toBe(0);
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

  it("sizes the backing store at half the device pixel ratio", async () => {
    vi.stubGlobal("innerWidth", 1440);
    vi.stubGlobal("innerHeight", 900);
    vi.stubGlobal("devicePixelRatio", 2);
    await renderWithWebgl();
    await flushRealtimeFrames();

    expect(canvas()).toHaveProperty("width", 1440);
    expect(canvas()).toHaveProperty("height", 900);
    const frame = drawn.at(-1)!;
    expect(frame.viewport).toEqual({ width: 1440, height: 900 });
    expect(frame.scale).toBe(1);
  });

  it("redraws when the page moves under it, and only then", async () => {
    await renderWithWebgl();
    await flushRealtimeFrames();
    const settled = drawn.length;

    await flushRealtimeFrames(5);
    expect(drawn).toHaveLength(settled);

    flySpace()!.getBoundingClientRect = () => rect(0, 0, 100, 120);
    await flushRealtimeFrames(2);

    expect(drawn.length).toBeGreaterThan(settled);
    expect(drawn.at(-1)!.zones.flyBottom).toBe(120);
  });
});

describe("arrival", () => {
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

  it("arrives in one step under reduced motion", async () => {
    vi.stubGlobal("matchMedia", (query: string) => ({
      matches: query.includes("prefers-reduced-motion"),
      media: query,
      addEventListener: () => {},
      removeEventListener: () => {},
    }));
    await renderWithWebgl();
    await runFrame(0);
    await runFrame(100);

    expect(drawn.map((frame) => frame.master)).toEqual([1]);
  });

  it("fades the show up again when Lights comes back on, but house lights appear at once", async () => {
    const user = userEvent.setup({ delay: null });
    await renderWithWebgl();
    for (const t of [0, 2400, 2500]) await runFrame(t);

    await user.click(screen.getByRole("button", { name: "Lights" }));
    await runFrame(3000);
    expect(drawn.at(-1)!.master).toBe(1);

    await user.click(screen.getByRole("button", { name: "Lights" }));
    await runFrame(4000);
    const restart = drawn.at(-1)!.master;
    await runFrame(5000);
    await runFrame(6500);

    expect(restart).toBe(0);
    expect(drawn.at(-1)!.master).toBe(1);
    expect(rigLayer()).toHaveAttribute("data-rig-mode", "show");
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
