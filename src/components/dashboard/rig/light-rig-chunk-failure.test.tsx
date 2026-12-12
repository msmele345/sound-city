import { render, waitFor } from "@testing-library/react";
import type { AnchorHTMLAttributes, ReactNode } from "react";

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

// The renderer chunk fails to load, as it would on a dropped connection.
vi.mock("./webgl-renderer", () => {
  throw new Error("chunk failed to load");
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

it("falls back to the still, silently, when the renderer fails to load", async () => {
  vi.stubGlobal("WebGL2RenderingContext", class {});
  global.fetch = vi.fn().mockReturnValue(new Promise(() => {}));
  const error = vi.spyOn(console, "error").mockImplementation(() => {});

  render(
    <PublicShell>
      <p>View</p>
    </PublicShell>,
  );

  await waitFor(() =>
    expect(document.querySelector("[data-rig]")).toHaveAttribute("data-rig", "still"),
  );
  expect(error).not.toHaveBeenCalled();
});
