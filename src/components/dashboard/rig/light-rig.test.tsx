import { render } from "@testing-library/react";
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

function renderShell() {
  return render(
    <PublicShell>
      <p>View</p>
    </PublicShell>,
  );
}

beforeEach(() => {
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

  it("shows the look the broadcast program pins with ?rig-at", () => {
    window.history.replaceState(null, "", "/?rig-at=200");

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
