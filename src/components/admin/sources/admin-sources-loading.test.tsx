import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import { navigationStub } from "@/test/navigation-stub";

import { AdminShell } from "../admin-shell";
import { adminSecretHeader } from "../use-admin-session";
import { AdminSourceTargets } from "./admin-source-targets";

const fetchMock = vi.fn();

const emptyCatalog = { venues: [], artists: [], events: [], sources: [] };
const emptySourceTargets = { owners: [], targets: [], healthByTarget: {} };
const emptyRefreshRuns = {
  runs: [],
  logsByRun: {},
  outcomesByRun: {},
  reviewItems: [],
};

const sourceTargetsWithSmartbar = {
  owners: [
    {
      id: "source_owner_smartbar",
      cityId: "city_chicago",
      name: "Smartbar",
      slug: "smartbar",
      kind: "venue",
      notes: "",
    },
  ],
  targets: [
    {
      id: "source_target_smartbar_calendar",
      ownerId: "source_owner_smartbar",
      cityId: "city_chicago",
      url: "https://smartbarchicago.com/calendar",
      sourceType: "official-venue-calendar",
      parserStrategy: "venue-calendar",
      trustLevel: "primary",
      enabled: true,
      confidenceAdjustment: 0,
      healthStatus: "healthy",
      failureCount: 0,
      rejectionCount: 0,
      duplicateCount: 0,
      refreshCadence: "daily",
      lastFetchedAt: null,
      lastSuccessfulRunAt: null,
      lastFailureAt: null,
      lastFailureReason: null,
      notes: "",
    },
  ],
  healthByTarget: {},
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
  navigationStub.pathname = "/admin/sources";
  fetchMock.mockReset();
  global.fetch = fetchMock;
  window.sessionStorage.clear();
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("AdminSourceTargets loading and retry", () => {
  it("shows a loading status before source targets arrive and empty copy only after ready", async () => {
    let releaseSourceTargets: () => void = () => {};
    fetchMock.mockImplementation((url: string) => {
      if (url.startsWith("/api/admin/source-targets")) {
        return new Promise((resolve) => {
          releaseSourceTargets = () => resolve(respond(emptySourceTargets));
        });
      }
      if (url.startsWith("/api/admin/catalog")) return respond(emptyCatalog);
      return respond(emptyRefreshRuns);
    });

    render(
      <AdminShell>
        <AdminSourceTargets />
      </AdminShell>,
    );

    const targetsRegion = screen.getByRole("region", {
      name: /targets by owner/i,
    });
    const loading = within(targetsRegion).getByRole("status", {
      name: /loading source targets/i,
    });
    expect(loading).toHaveAttribute("aria-busy", "true");
    expect(screen.queryByText(/no source owners yet/i)).not.toBeInTheDocument();

    releaseSourceTargets();

    expect(
      await screen.findByText(/no source owners yet/i),
    ).toBeInTheDocument();
    expect(
      within(targetsRegion).queryByRole("status", {
        name: /loading source targets/i,
      }),
    ).not.toBeInTheDocument();
  });

  it("shows one error and Retry on a failed source target load, retries only source targets, updates counts, and moves focus", async () => {
    const user = userEvent.setup({ delay: null });
    let sourceTargetAttempt = 0;
    let releaseRetry: () => void = () => {};

    fetchMock.mockImplementation((url: string) => {
      if (url.startsWith("/api/admin/source-targets")) {
        sourceTargetAttempt += 1;
        if (sourceTargetAttempt === 1) {
          return respond({ error: "Source targets unavailable" }, 500);
        }
        return new Promise((resolve) => {
          releaseRetry = () => resolve(respond(sourceTargetsWithSmartbar));
        });
      }
      if (url.startsWith("/api/admin/catalog")) return respond(emptyCatalog);
      return respond(emptyRefreshRuns);
    });

    render(
      <AdminShell>
        <AdminSourceTargets />
      </AdminShell>,
    );

    const targetsRegion = screen.getByRole("region", {
      name: /targets by owner/i,
    });
    expect(
      await within(targetsRegion).findByRole("alert"),
    ).toHaveTextContent(/source targets unavailable/i);
    expect(
      screen.getByRole("alert", { name: /admin error/i }),
    ).toBeEmptyDOMElement();
    expect(
      within(targetsRegion).getAllByRole("button", { name: /^retry$/i }),
    ).toHaveLength(1);
    expect(screen.queryByText(/no source owners yet/i)).not.toBeInTheDocument();
    expect(screen.queryByText("Enabled sources")).not.toBeInTheDocument();

    const catalogBefore = requestsTo("/api/admin/catalog").length;
    const refreshBefore = requestsTo("/api/admin/refresh-runs").length;

    await user.click(
      within(targetsRegion).getByRole("button", { name: /^retry$/i }),
    );

    const retryingButton = within(targetsRegion).getByRole("button", {
      name: /retrying/i,
    });
    expect(retryingButton).toBeDisabled();
    await user.click(retryingButton);
    expect(requestsTo("/api/admin/source-targets")).toHaveLength(2);
    expect(requestsTo("/api/admin/catalog")).toHaveLength(catalogBefore);
    expect(requestsTo("/api/admin/refresh-runs")).toHaveLength(refreshBefore);

    releaseRetry();

    expect(
      await screen.findByRole("listitem", {
        name: /smartbarchicago\.com\/calendar source target/i,
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("listitem", { name: "Enabled sources: 1" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: /targets by owner/i }),
    ).toHaveFocus();
  });

  it("opens the shared unlock form on a 401 instead of a Retry error and loads after unlock", async () => {
    const user = userEvent.setup({ delay: null });
    fetchMock.mockImplementation((url: string, init?: RequestInit) => {
      const secret = new Headers(init?.headers).get(adminSecretHeader);
      if (secret !== "door-code") {
        return respond({ error: "Admin secret required" }, 401);
      }
      if (url.startsWith("/api/admin/source-targets")) {
        return respond(sourceTargetsWithSmartbar);
      }
      if (url.startsWith("/api/admin/catalog")) return respond(emptyCatalog);
      return respond(emptyRefreshRuns);
    });

    render(
      <AdminShell>
        <AdminSourceTargets />
      </AdminShell>,
    );

    const unlock = await screen.findByRole("form", { name: /^unlock admin$/i });
    expect(
      screen.queryByRole("button", { name: /^retry$/i }),
    ).not.toBeInTheDocument();

    await user.type(within(unlock).getByLabelText(/admin secret/i), "door-code");
    await user.click(within(unlock).getByRole("button", { name: /unlock/i }));

    expect(
      await screen.findByRole("listitem", {
        name: /smartbarchicago\.com\/calendar source target/i,
      }),
    ).toBeInTheDocument();
  });

  it("keeps the last loaded source targets visible and shows the saved message if reload fails after a change", async () => {
    const user = userEvent.setup({ delay: null });
    let sourceTargetGets = 0;

    fetchMock.mockImplementation((url: string, init?: RequestInit) => {
      if (url.startsWith("/api/admin/source-targets")) {
        if (init?.method === "PATCH") {
          return respond({ ok: true });
        }
        sourceTargetGets += 1;
        if (sourceTargetGets === 1) return respond(sourceTargetsWithSmartbar);
        return respond({ error: "Source targets unavailable" }, 500);
      }
      if (url.startsWith("/api/admin/catalog")) return respond(emptyCatalog);
      return respond(emptyRefreshRuns);
    });

    render(
      <AdminShell>
        <AdminSourceTargets />
      </AdminShell>,
    );

    const targetRow = await screen.findByRole("listitem", {
      name: /smartbarchicago\.com\/calendar source target/i,
    });
    await user.click(
      within(targetRow).getByRole("button", { name: /^disable/i }),
    );

    await waitFor(() =>
      expect(
        screen.getByRole("alert", { name: /admin error/i }),
      ).toHaveTextContent(
        /source target disabled, but the list could not be reloaded/i,
      ),
    );
    expect(
      screen.getByRole("listitem", {
        name: /smartbarchicago\.com\/calendar source target/i,
      }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /^retry$/i }),
    ).not.toBeInTheDocument();
  });
});
