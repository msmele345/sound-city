import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import { navigationStub } from "@/test/navigation-stub";

import { AdminShell } from "../admin-shell";
import { adminSecretHeader } from "../use-admin-session";
import { AdminReviewQueue } from "./admin-review-queue";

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

const refreshData = {
  runs: [
    {
      id: "refresh_run_chicago_1",
      cityId: "city_chicago",
      trigger: "manual",
      status: "partial",
      triggeredBy: "admin-secret",
      startedAt: "2026-06-12T10:00:00.000Z",
      finishedAt: "2026-06-12T10:00:04.000Z",
      sourceTargetsChecked: 1,
      sourceTargetsFailed: 1,
      draftsCreated: 1,
      updatesProposed: 0,
      duplicatesFlagged: 0,
      staleTasksCreated: 0,
      errorSummary: null,
      createdAt: "2026-06-12T10:00:00.000Z",
    },
  ],
  logsByRun: {},
  outcomesByRun: {
    refresh_run_chicago_1: [
      {
        id: "outcome_1",
        runId: "refresh_run_chicago_1",
        sourceTargetId: "source_target_smartbar_calendar",
        status: "failed",
        errorDetails: { message: "Upstream returned 503" },
      },
    ],
  },
  reviewItems: [
    {
      id: "review_item_1",
      runId: "refresh_run_chicago_1",
      lane: "new-event",
      status: "pending",
      priority: 80,
      confidence: 86,
      normalizedDraft: { title: "Late Shift Control Room" },
      evidence: { sourceUrls: [], excerpts: [], contentHashes: [] },
    },
    {
      id: "review_item_2",
      runId: "refresh_run_chicago_1",
      lane: "new-event",
      status: "approved",
      priority: 80,
      confidence: 86,
      normalizedDraft: { title: "Already Approved Night" },
      evidence: { sourceUrls: [], excerpts: [], contentHashes: [] },
    },
  ],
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
  navigationStub.pathname = "/admin/review";
  fetchMock.mockReset();
  global.fetch = fetchMock;
  window.sessionStorage.clear();
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("AdminReviewQueue loading and retry", () => {
  it("shows loading skeletons before refresh data arrives and empty copy only after ready", async () => {
    let releaseRefresh: () => void = () => {};
    fetchMock.mockImplementation((url: string) => {
      if (url.startsWith("/api/admin/refresh-runs")) {
        return new Promise((resolve) => {
          releaseRefresh = () => resolve(respond(emptyRefreshRuns));
        });
      }
      if (url.startsWith("/api/admin/source-targets")) {
        return respond(emptySourceTargets);
      }
      return respond(emptyCatalog);
    });

    render(
      <AdminShell>
        <AdminReviewQueue />
      </AdminShell>,
    );

    expect(
      screen.getByRole("status", { name: /loading refresh runs/i }),
    ).toHaveAttribute("aria-busy", "true");
    expect(
      screen.getByRole("status", { name: /loading source health/i }),
    ).toHaveAttribute("aria-busy", "true");
    expect(
      screen.getByRole("status", { name: /loading review lanes/i }),
    ).toHaveAttribute("aria-busy", "true");
    expect(screen.queryByText(/no refresh runs yet/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/no pending items/i)).not.toBeInTheDocument();

    releaseRefresh();

    expect(await screen.findByText(/no refresh runs yet/i)).toBeInTheDocument();
    expect(
      screen.queryByRole("status", { name: /loading refresh runs/i }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("status", { name: /loading review lanes/i }),
    ).not.toBeInTheDocument();
  });

  it("shows one error and one Retry when refresh data fails, retries only refresh, updates counts, and moves focus", async () => {
    const user = userEvent.setup({ delay: null });
    let refreshAttempt = 0;
    let releaseRetry: () => void = () => {};

    fetchMock.mockImplementation((url: string) => {
      if (url.startsWith("/api/admin/refresh-runs")) {
        refreshAttempt += 1;
        if (refreshAttempt === 1) {
          return Promise.reject(new TypeError("Failed to fetch"));
        }
        return new Promise((resolve) => {
          releaseRetry = () => resolve(respond(refreshData));
        });
      }
      if (url.startsWith("/api/admin/source-targets")) {
        return respond(sourceTargetsWithSmartbar);
      }
      return respond(emptyCatalog);
    });

    render(
      <AdminShell>
        <AdminReviewQueue />
      </AdminShell>,
    );

    const refreshRegion = screen.getByRole("region", {
      name: /refresh review/i,
    });
    expect(
      await within(refreshRegion).findByRole("alert"),
    ).toHaveTextContent(/refresh runs unavailable/i);
    // Announced once across all regions needing refresh data, and not by shell.
    expect(
      screen.getByRole("alert", { name: /admin error/i }),
    ).toBeEmptyDOMElement();
    expect(screen.getAllByRole("button", { name: /^retry$/i })).toHaveLength(1);
    expect(screen.queryByText(/no refresh runs yet/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/no pending items/i)).not.toBeInTheDocument();
    expect(
      screen.queryByRole("link", { name: /pending review/i }),
    ).not.toBeInTheDocument();

    const catalogBefore = requestsTo("/api/admin/catalog").length;
    const sourceTargetsBefore = requestsTo("/api/admin/source-targets").length;

    await user.click(screen.getByRole("button", { name: /^retry$/i }));

    const retryingButton = screen.getByRole("button", { name: /retrying/i });
    expect(retryingButton).toBeDisabled();
    await user.click(retryingButton);
    expect(requestsTo("/api/admin/refresh-runs")).toHaveLength(2);
    expect(requestsTo("/api/admin/catalog")).toHaveLength(catalogBefore);
    expect(requestsTo("/api/admin/source-targets")).toHaveLength(
      sourceTargetsBefore,
    );

    releaseRetry();

    expect(
      await screen.findByRole("button", { name: /late shift control room/i }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "Review Queue, 1 pending review" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("listitem", { name: "Pending reviews: 1" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: /refresh review/i }),
    ).toHaveFocus();
  });

  it("keeps runs and lanes working when source targets fail, shows fallback names and '—' coverage with Retry for source targets", async () => {
    const user = userEvent.setup({ delay: null });
    let sourceTargetAttempt = 0;

    fetchMock.mockImplementation((url: string) => {
      if (url.startsWith("/api/admin/refresh-runs")) {
        return respond(refreshData);
      }
      if (url.startsWith("/api/admin/source-targets")) {
        sourceTargetAttempt += 1;
        if (sourceTargetAttempt === 1) {
          return respond({ error: "Source targets unavailable" }, 500);
        }
        return respond(sourceTargetsWithSmartbar);
      }
      return respond(emptyCatalog);
    });

    render(
      <AdminShell>
        <AdminReviewQueue />
      </AdminShell>,
    );

    // Runs and lanes still work.
    expect(
      await screen.findByRole("button", { name: /late shift control room/i }),
    ).toBeInTheDocument();
    expect(screen.getByText(/refresh_run_chicago_1/i)).toBeInTheDocument();
    // Failed target uses its fallback name.
    expect(
      screen.getByText(/source_target_smartbar_calendar/i),
    ).toBeInTheDocument();

    // Source Health shows "—" for coverage, keeps approval rate, and offers Retry.
    const refreshRegion = screen.getByRole("region", {
      name: /refresh review/i,
    });
    const sourceHealth = within(refreshRegion).getByRole("region", {
      name: /source health/i,
    });
    expect(
      within(sourceHealth).getByRole("definition", { name: /last coverage/i }),
    ).toHaveTextContent("—");
    expect(
      within(sourceHealth).getByRole("definition", { name: /approval rate/i }),
    ).toHaveTextContent("100%");
    expect(within(sourceHealth).getByRole("alert")).toHaveTextContent(
      /source targets unavailable/i,
    );
    expect(
      screen.getByRole("alert", { name: /admin error/i }),
    ).toBeEmptyDOMElement();

    const refreshBefore = requestsTo("/api/admin/refresh-runs").length;
    const catalogBefore = requestsTo("/api/admin/catalog").length;

    await user.click(
      within(sourceHealth).getByRole("button", { name: /^retry$/i }),
    );

    await waitFor(() =>
      expect(
        within(sourceHealth).getByRole("definition", {
          name: /last coverage/i,
        }),
      ).toHaveTextContent("1/1"),
    );
    expect(requestsTo("/api/admin/source-targets")).toHaveLength(2);
    expect(requestsTo("/api/admin/refresh-runs")).toHaveLength(refreshBefore);
    expect(requestsTo("/api/admin/catalog")).toHaveLength(catalogBefore);
    expect(
      screen.getByRole("link", { name: /smartbarchicago\.com/i }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("listitem", { name: "Enabled sources: 1" }),
    ).toBeInTheDocument();
    expect(
      within(sourceHealth).getByRole("heading", { name: /source health/i }),
    ).toHaveFocus();
  });

  it("opens the shared unlock form on a 401 instead of a Retry error and loads after unlock", async () => {
    const user = userEvent.setup({ delay: null });
    fetchMock.mockImplementation((url: string, init?: RequestInit) => {
      const secret = new Headers(init?.headers).get(adminSecretHeader);
      if (secret !== "door-code") {
        return respond({ error: "Admin secret required" }, 401);
      }
      if (url.startsWith("/api/admin/refresh-runs")) return respond(refreshData);
      if (url.startsWith("/api/admin/source-targets")) {
        return respond(sourceTargetsWithSmartbar);
      }
      return respond(emptyCatalog);
    });

    render(
      <AdminShell>
        <AdminReviewQueue />
      </AdminShell>,
    );

    const unlock = await screen.findByRole("form", { name: /^unlock admin$/i });
    expect(
      screen.queryByRole("button", { name: /^retry$/i }),
    ).not.toBeInTheDocument();

    await user.type(within(unlock).getByLabelText(/admin secret/i), "door-code");
    await user.click(within(unlock).getByRole("button", { name: /unlock/i }));

    expect(
      await screen.findByRole("button", { name: /late shift control room/i }),
    ).toBeInTheDocument();
  });

  it("keeps the last loaded review data visible and shows the saved message if reload fails after a decision", async () => {
    const user = userEvent.setup({ delay: null });
    let refreshGets = 0;

    fetchMock.mockImplementation((url: string, init?: RequestInit) => {
      if (url.startsWith("/api/admin/refresh-runs")) {
        refreshGets += 1;
        if (refreshGets === 1) return respond(refreshData);
        return respond({ error: "Refresh runs unavailable" }, 500);
      }
      if (url === "/api/admin/review-items" && init?.method === "POST") {
        return respond({ reviewItem: { status: "approved" } });
      }
      if (url.startsWith("/api/admin/source-targets")) {
        return respond(sourceTargetsWithSmartbar);
      }
      return respond(emptyCatalog);
    });

    render(
      <AdminShell>
        <AdminReviewQueue />
      </AdminShell>,
    );

    await screen.findByRole("button", { name: /late shift control room/i });
    const actions = screen.getByRole("group", {
      name: /actions for late shift control room/i,
    });
    await user.click(within(actions).getByRole("button", { name: /^approve$/i }));

    await waitFor(() =>
      expect(
        screen.getByRole("alert", { name: /admin error/i }),
      ).toHaveTextContent(
        /review item approved, but the list could not be reloaded/i,
      ),
    );
    expect(screen.getByText(/refresh_run_chicago_1/i)).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /^retry$/i }),
    ).not.toBeInTheDocument();
  });
});
