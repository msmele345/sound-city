import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { AnchorHTMLAttributes, ReactNode } from "react";
import { renderToString } from "react-dom/server";

import { navigationStub } from "@/test/navigation-stub";

import { PublicShell } from "../public-shell";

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

const focusable = "a[href], button, input, select, textarea, [tabindex]";

function flySpace() {
  return document.querySelector('[data-rig-zone="open"]');
}

function rigLayer() {
  return document.querySelector("[data-rig]");
}

/** Records the mode of every rig layer that ever reaches the DOM, not just the one left standing. */
function watchRigLayers() {
  const seen = new Set<Element>();
  const modes: (string | null)[] = [];
  const record = (nodes: Iterable<Node>) => {
    for (const node of nodes) {
      if (!(node instanceof Element)) continue;
      const layers = node.matches("[data-rig]") ? [node] : [];
      for (const layer of [...layers, ...node.querySelectorAll("[data-rig]")]) {
        if (seen.has(layer)) continue;
        seen.add(layer);
        modes.push(layer.getAttribute("data-rig-mode"));
      }
    }
  };
  const observer = new MutationObserver((mutations) => {
    for (const mutation of mutations) record(mutation.addedNodes);
  });
  observer.observe(document.body, { childList: true, subtree: true });
  return {
    modes: () => {
      for (const mutation of observer.takeRecords()) record(mutation.addedNodes);
      return modes;
    },
    stop: () => observer.disconnect(),
  };
}

function renderShell() {
  return render(
    <PublicShell>
      <p>View</p>
    </PublicShell>,
  );
}

beforeEach(() => {
  localStorage.clear();
  global.fetch = vi.fn().mockReturnValue(new Promise(() => {}));
  window.history.replaceState(null, "", "/");
});

describe("rig on For You", () => {
  it("hangs a fly space and a rig layer that assistive technology and the keyboard never reach", () => {
    renderShell();

    for (const element of [flySpace(), rigLayer()]) {
      expect(element).toBeInTheDocument();
      expect(element).toHaveAttribute("aria-hidden", "true");
      expect(element).not.toHaveAttribute("tabindex");
      expect(element!.querySelectorAll(focusable)).toHaveLength(0);
    }
  });

  it("paints the fly space but a dark room on first paint", () => {
    const html = renderToString(
      <PublicShell>
        <p>View</p>
      </PublicShell>,
    );

    expect(html).toContain('data-rig-zone="open"');
    expect(html).not.toContain("data-rig=");
  });

  it("draws the CSS still where there is no WebGL2, as in jsdom", () => {
    renderShell();

    expect(rigLayer()).toHaveAttribute("data-rig", "still");
    expect(rigLayer()!.querySelector("canvas")).not.toBeInTheDocument();
  });

  it("shows the look the broadcast program pins with ?rig-at", () => {
    window.history.replaceState(null, "", "/?rig-at=200");

    renderShell();

    expect(rigLayer()).toHaveAttribute("data-look", "cyan-cut");
  });

  it("shows the look the show has reached when it plays from a point with ?rig-play", () => {
    // 90 s of the cycle is Red room: the offset alone puts the show in Violet haze.
    vi.spyOn(Date, "now").mockReturnValue(90_000);
    window.history.replaceState(null, "", "/?rig-play=375");

    renderShell();

    expect(rigLayer()).toHaveAttribute("data-look", "violet-haze");
  });

  it.each(["/events", "/artists", "/venues", "/saved"])(
    "keeps %s a calm work view with no rig and no fly space",
    (pathname) => {
      navigationStub.pathname = pathname;

      renderShell();

      expect(flySpace()).not.toBeInTheDocument();
      expect(rigLayer()).not.toBeInTheDocument();
      expect(
        screen.queryByRole("button", { name: "Lights" }),
      ).not.toBeInTheDocument();
    },
  );

  it("takes the rig and the fly space down when the listener leaves For You", () => {
    const { rerender } = renderShell();
    expect(rigLayer()).toBeInTheDocument();

    navigationStub.pathname = "/events";
    rerender(
      <PublicShell>
        <p>View</p>
      </PublicShell>,
    );

    expect(flySpace()).not.toBeInTheDocument();
    expect(rigLayer()).not.toBeInTheDocument();
  });
});

describe("Lights", () => {
  it("is on by default, in the masthead while the catalog counts still load", () => {
    renderShell();

    expect(screen.getByRole("button", { name: "Lights" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
  });

  it("turns the show down to house lights when clicked, and keeps the choice", async () => {
    const user = userEvent.setup({ delay: null });
    renderShell();
    const lights = screen.getByRole("button", { name: "Lights" });
    expect(rigLayer()).toHaveAttribute("data-rig-mode", "show");

    await user.click(lights);

    expect(lights).toHaveAttribute("aria-pressed", "false");
    expect(lights).toHaveFocus();
    expect(localStorage.getItem("sound-city.lights.v1")).toBe("off");
    expect(rigLayer()).toHaveAttribute("data-rig-mode", "house");
  });

  it("never shows the show to a listener who left Lights off, not even for one frame", () => {
    localStorage.setItem("sound-city.lights.v1", "off");
    const layers = watchRigLayers();

    renderShell();

    expect(layers.modes()).toEqual(["house"]);
    expect(screen.getByRole("button", { name: "Lights" })).toHaveAttribute(
      "aria-pressed",
      "false",
    );
    layers.stop();
  });

  it("remembers Lights off when the listener comes back", async () => {
    const user = userEvent.setup({ delay: null });
    const first = renderShell();
    await user.click(screen.getByRole("button", { name: "Lights" }));
    first.unmount();
    const layers = watchRigLayers();

    renderShell();

    expect(layers.modes()).toEqual(["house"]);
    expect(rigLayer()).toHaveAttribute("data-rig-mode", "house");
    expect(screen.getByRole("button", { name: "Lights" })).toHaveAttribute(
      "aria-pressed",
      "false",
    );
    layers.stop();
  });

  it("brings the show back when the listener turns Lights on again", async () => {
    const user = userEvent.setup({ delay: null });
    renderShell();
    const lights = screen.getByRole("button", { name: "Lights" });
    await user.click(lights);
    expect(rigLayer()).toHaveAttribute("data-rig-mode", "house");

    await user.click(lights);

    expect(rigLayer()).toHaveAttribute("data-rig-mode", "show");
    expect(lights).toHaveFocus();
    expect(lights).toHaveAttribute("aria-pressed", "true");
    expect(localStorage.getItem("sound-city.lights.v1")).toBe("on");
  });

  it("renders pressed on the server, where the default is on", () => {
    const html = renderToString(
      <PublicShell>
        <p>View</p>
      </PublicShell>,
    );

    const lights = html.match(/<button[^>]*>Lights<\/button>/)?.[0];
    expect(lights).toContain('aria-pressed="true"');
  });
});
