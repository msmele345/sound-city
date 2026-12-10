import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import { navigationStub } from "@/test/navigation-stub";

import { AdminShell } from "../admin-shell";
import { adminSecretHeader } from "../use-admin-session";
import { AdminCatalog } from "./admin-catalog";

const fetchMock = vi.fn();

const emptyCatalog = { venues: [], artists: [], events: [], sources: [] };
const emptySourceTargets = { owners: [], targets: [], healthByTarget: {} };
const emptyRefreshRuns = {
  runs: [],
  logsByRun: {},
  outcomesByRun: {},
  reviewItems: [],
};

const catalogWithVenue = {
  venues: [
    {
      id: "venue_smartbar",
      citySlug: "chicago",
      name: "Smartbar",
      slug: "smartbar",
      neighborhood: "Wrigleyville",
      address: "3730 N Clark St",
      capacity: 400,
      source: {
        id: "source_smartbar",
        title: "Smartbar venue page",
        url: "https://smartbarchicago.com",
        lastVerifiedAt: "2026-05-15",
      },
      signals: [],
    },
  ],
  artists: [],
  events: [],
  sources: [],
};

function respond(body: unknown, status = 200) {
  return Promise.resolve({
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  });
}

function requestsTo(path: string) {
  return fetchMock.mock.calls.filter(([url]) => String(url).startsWith(path));
}

beforeEach(() => {
  navigationStub.pathname = "/admin";
  fetchMock.mockReset();
  global.fetch = fetchMock;
  window.sessionStorage.clear();
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("AdminCatalog loading and retry", () => {
  it("shows a loading status before catalog data arrives and empty copy only after ready", async () => {
    let releaseCatalog: () => void = () => {};
    fetchMock.mockImplementation((url: string) => {
      if (url.startsWith("/api/admin/catalog")) {
        return new Promise((resolve) => {
          releaseCatalog = () => resolve(respond(emptyCatalog));
        });
      }
      if (url.startsWith("/api/admin/source-targets")) {
        return respond(emptySourceTargets);
      }
      return respond(emptyRefreshRuns);
    });

    render(
      <AdminShell>
        <AdminCatalog />
      </AdminShell>,
    );

    const listsRegion = screen.getByRole("region", { name: /catalog lists/i });
    const loading = within(listsRegion).getByRole("status", {
      name: /loading catalog/i,
    });
    expect(loading).toHaveAttribute("aria-busy", "true");
    expect(screen.queryByText(/no venues yet/i)).not.toBeInTheDocument();

    releaseCatalog();

    expect(await screen.findByText(/no venues yet/i)).toBeInTheDocument();
    expect(
      within(listsRegion).queryByRole("status", { name: /loading catalog/i }),
    ).not.toBeInTheDocument();
  });

  it("shows one error and Retry on a failed catalog load, retries only catalog, updates counts, and moves focus", async () => {
    const user = userEvent.setup({ delay: null });
    let catalogAttempt = 0;
    let releaseRetry: () => void = () => {};

    fetchMock.mockImplementation((url: string) => {
      if (url.startsWith("/api/admin/catalog")) {
        catalogAttempt += 1;
        if (catalogAttempt === 1) {
          return Promise.reject(new TypeError("Failed to fetch"));
        }
        return new Promise((resolve) => {
          releaseRetry = () => resolve(respond(catalogWithVenue));
        });
      }
      if (url.startsWith("/api/admin/source-targets")) {
        return respond(emptySourceTargets);
      }
      return respond(emptyRefreshRuns);
    });

    render(
      <AdminShell>
        <AdminCatalog />
      </AdminShell>,
    );

    const listsRegion = screen.getByRole("region", { name: /catalog lists/i });
    expect(
      await within(listsRegion).findByRole("alert"),
    ).toHaveTextContent(/admin catalog unavailable/i);
    // Announced once by the region, not duplicated in the shell error bar.
    expect(
      screen.getByRole("alert", { name: /admin error/i }),
    ).toBeEmptyDOMElement();
    expect(within(listsRegion).getAllByRole("button", { name: /^retry$/i })).toHaveLength(1);
    expect(screen.queryByText(/no venues yet/i)).not.toBeInTheDocument();
    expect(screen.queryByText("Catalog records")).not.toBeInTheDocument();

    const sourceTargetsBefore = requestsTo("/api/admin/source-targets").length;
    const refreshBefore = requestsTo("/api/admin/refresh-runs").length;

    const retryButton = within(listsRegion).getByRole("button", {
      name: /^retry$/i,
    });
    await user.click(retryButton);

    const retryingButton = within(listsRegion).getByRole("button", {
      name: /retrying/i,
    });
    expect(retryingButton).toBeDisabled();
    // Clicking again while in flight cannot fire a second request.
    await user.click(retryingButton);
    expect(requestsTo("/api/admin/catalog")).toHaveLength(2);
    expect(requestsTo("/api/admin/source-targets")).toHaveLength(sourceTargetsBefore);
    expect(requestsTo("/api/admin/refresh-runs")).toHaveLength(refreshBefore);

    releaseRetry();

    expect(
      await screen.findByRole("listitem", { name: /smartbar venue record/i }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("listitem", { name: "Catalog records: 1" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: /catalog lists/i }),
    ).toHaveFocus();
  });

  it("opens the shared unlock form on a 401 instead of a Retry error and loads after unlock", async () => {
    const user = userEvent.setup({ delay: null });
    fetchMock.mockImplementation((url: string, init?: RequestInit) => {
      const secret = new Headers(init?.headers).get(adminSecretHeader);
      if (secret !== "door-code") {
        return respond({ error: "Admin secret required" }, 401);
      }
      if (url.startsWith("/api/admin/catalog")) return respond(catalogWithVenue);
      if (url.startsWith("/api/admin/source-targets")) return respond(emptySourceTargets);
      return respond(emptyRefreshRuns);
    });

    render(
      <AdminShell>
        <AdminCatalog />
      </AdminShell>,
    );

    const unlock = await screen.findByRole("form", { name: /^unlock admin$/i });
    expect(
      screen.queryByRole("button", { name: /^retry$/i }),
    ).not.toBeInTheDocument();

    await user.type(within(unlock).getByLabelText(/admin secret/i), "door-code");
    await user.click(within(unlock).getByRole("button", { name: /unlock/i }));

    expect(
      await screen.findByRole("listitem", { name: /smartbar venue record/i }),
    ).toBeInTheDocument();
  });

  it("keeps the last loaded catalog visible and shows the saved message if reload fails after a change", async () => {
    const user = userEvent.setup({ delay: null });
    let catalogGets = 0;

    fetchMock.mockImplementation((url: string, init?: RequestInit) => {
      if (url.startsWith("/api/admin/catalog")) {
        if (init?.method === "PATCH") {
          return respond({ ok: true });
        }
        catalogGets += 1;
        if (catalogGets === 1) return respond(catalogWithVenue);
        return respond({ error: "Admin catalog unavailable" }, 500);
      }
      if (url.startsWith("/api/admin/source-targets")) return respond(emptySourceTargets);
      return respond(emptyRefreshRuns);
    });

    render(
      <AdminShell>
        <AdminCatalog />
      </AdminShell>,
    );

    const venueRow = await screen.findByRole("listitem", {
      name: /smartbar venue record/i,
    });
    await user.click(
      within(venueRow).getByRole("button", { name: /^edit smartbar$/i }),
    );
    const form = within(venueRow).getByRole("form", { name: /edit smartbar/i });
    await user.click(
      within(form).getByRole("button", { name: /save changes/i }),
    );

    await waitFor(() =>
      expect(
        screen.getByRole("alert", { name: /admin error/i }),
      ).toHaveTextContent(/venue saved, but the list could not be reloaded/i),
    );
    expect(
      screen.getByRole("listitem", { name: /smartbar venue record/i }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /^retry$/i }),
    ).not.toBeInTheDocument();
  });
});
