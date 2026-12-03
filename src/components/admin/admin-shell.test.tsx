import { render, screen, within } from "@testing-library/react";

import { navigationStub } from "@/test/navigation-stub";

import { AdminCatalog } from "./catalog/admin-catalog";
import { AdminShell } from "./admin-shell";

const fetchMock = vi.fn();

beforeEach(() => {
  fetchMock.mockReset();
  global.fetch = fetchMock;
  window.sessionStorage.clear();
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("AdminShell", () => {
  it("provides the shared frame around every admin view", () => {
    navigationStub.pathname = "/admin";

    render(
      <AdminShell>
        <h1 tabIndex={-1}>Admin Catalog</h1>
      </AdminShell>,
    );

    expect(
      screen.getByRole("link", { name: /skip to content/i }),
    ).toHaveAttribute("href", "#content");

    const mains = screen.getAllByRole("main");
    expect(mains).toHaveLength(1);
    expect(mains[0]).toHaveAttribute("id", "content");

    expect(
      screen.getByRole("link", { name: /back to dashboard/i }),
    ).toHaveAttribute("href", "/");

    const nav = screen.getByRole("navigation", { name: /admin navigation/i });
    expect(within(nav).getByRole("link", { name: /catalog/i })).toHaveAttribute(
      "href",
      "/admin",
    );
    expect(within(nav).getByRole("link", { name: /sources/i })).toHaveAttribute(
      "href",
      "/admin/sources",
    );
  });

  it("marks only the current route in the admin nav", () => {
    navigationStub.pathname = "/admin";
    const { rerender } = render(
      <AdminShell>
        <p>View</p>
      </AdminShell>,
    );

    const nav = () =>
      screen.getByRole("navigation", { name: /admin navigation/i });

    expect(
      within(nav()).getByRole("link", { name: /catalog/i }),
    ).toHaveAttribute("aria-current", "page");
    expect(
      within(nav()).getByRole("link", { name: /sources/i }),
    ).not.toHaveAttribute("aria-current");

    navigationStub.pathname = "/admin/sources";
    rerender(
      <AdminShell>
        <p>View</p>
      </AdminShell>,
    );

    expect(
      within(nav()).getByRole("link", { name: /sources/i }),
    ).toHaveAttribute("aria-current", "page");
    expect(
      within(nav()).getByRole("link", { name: /catalog/i }),
    ).not.toHaveAttribute("aria-current");
  });

  it("moves focus to the new view heading only after a route change", () => {
    navigationStub.pathname = "/admin";
    const { rerender } = render(
      <AdminShell>
        <h1 tabIndex={-1}>Admin Catalog</h1>
      </AdminShell>,
    );

    expect(
      screen.getByRole("heading", { name: /admin catalog/i }),
    ).not.toHaveFocus();

    navigationStub.pathname = "/admin/sources";
    rerender(
      <AdminShell>
        <h1 tabIndex={-1}>Source Targets</h1>
      </AdminShell>,
    );

    expect(
      screen.getByRole("heading", { name: /source targets/i }),
    ).toHaveFocus();
  });

  it("keeps a locked view's unlock form inside the main landmark", async () => {
    navigationStub.pathname = "/admin";
    fetchMock.mockResolvedValue({
      ok: false,
      status: 401,
      json: async () => ({ error: "Admin secret required" }),
    });

    render(
      <AdminShell>
        <AdminCatalog />
      </AdminShell>,
    );

    const main = screen.getByRole("main");
    expect(await within(main).findByRole("form", { name: /unlock admin catalog/i })).toBeInTheDocument();
  });
});
