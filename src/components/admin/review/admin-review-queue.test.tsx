import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import { AdminReviewQueue } from "./admin-review-queue";
import { AdminShell } from "../admin-shell";

const fetchMock = vi.fn();

const emptyCatalog = { venues: [], artists: [], events: [], sources: [] };

const refreshSnapshot = {
  owners: [
    {
      id: "source_owner_smartbar",
      cityId: "city_chicago",
      name: "smartbar",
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
};

beforeEach(() => {
  fetchMock.mockReset();
  global.fetch = fetchMock;
  window.sessionStorage.clear();
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("AdminReviewQueue", () => {
  it("runs a manual refresh and shows run logs with review lanes", async () => {
    const user = userEvent.setup({ delay: null });
    const refreshBody = {
      runs: [
        {
          id: "refresh_run_city_chicago_1",
          cityId: "city_chicago",
          trigger: "manual",
          status: "succeeded",
          triggeredBy: "admin-secret",
          startedAt: "2026-06-12T10:00:00.000Z",
          finishedAt: "2026-06-12T10:00:01.000Z",
          sourceTargetsChecked: 1,
          sourceTargetsFailed: 0,
          draftsCreated: 1,
          updatesProposed: 1,
          duplicatesFlagged: 1,
          staleTasksCreated: 1,
          errorSummary: null,
          createdAt: "2026-06-12T10:00:00.000Z",
        },
      ],
      logsByRun: {
        refresh_run_city_chicago_1: [
          {
            id: "log_1",
            runId: "refresh_run_city_chicago_1",
            sourceTargetId: "source_target_smartbar_calendar",
            level: "info",
            message: "Dev parser created 4 review items",
            metadata: null,
            createdAt: "2026-06-12T10:00:01.000Z",
          },
        ],
      },
      reviewItems: [
        {
          id: "review_item_1",
          runId: "refresh_run_city_chicago_1",
          lane: "new-event",
          status: "pending",
          priority: 80,
          confidence: 86,
          normalizedDraft: { title: "Late Shift Control Room" },
          evidence: { sourceUrls: ["https://fixtures.test"], excerpts: [], contentHashes: [] },
        },
        {
          id: "review_item_2",
          runId: "refresh_run_city_chicago_1",
          lane: "proposed-update",
          status: "pending",
          priority: 70,
          confidence: 78,
          normalizedDraft: { title: "Bunker Signal" },
          evidence: { sourceUrls: ["https://fixtures.test"], excerpts: [], contentHashes: [] },
        },
      ],
    };

    fetchMock.mockImplementation((url: string, init?: RequestInit) => {
      if (url === "/api/admin/catalog?city=chicago") {
        return Promise.resolve({ ok: true, json: async () => emptyCatalog });
      }
      if (url === "/api/admin/source-targets?city=chicago") {
        return Promise.resolve({ ok: true, json: async () => refreshSnapshot });
      }
      if (url === "/api/admin/refresh-runs?city=chicago" && !init?.method) {
        return Promise.resolve({ ok: true, json: async () => refreshBody });
      }
      if (
        url === "/api/admin/refresh-runs?city=chicago" &&
        init?.method === "POST"
      ) {
        return Promise.resolve({
          ok: true,
          status: 201,
          json: async () => ({
            run: refreshBody.runs[0],
            logs: refreshBody.logsByRun.refresh_run_city_chicago_1,
            reviewItems: refreshBody.reviewItems,
          }),
        });
      }
      return Promise.reject(new Error(`Unexpected fetch ${url}`));
    });

    render(
      <AdminShell>
        <AdminReviewQueue />
      </AdminShell>,
    );

    await user.click(
      await screen.findByRole("button", { name: /run refresh/i }),
    );

    expect(fetchMock).toHaveBeenCalledWith(
      "/api/admin/refresh-runs?city=chicago",
      expect.objectContaining({ method: "POST" }),
    );
    const logs = await screen.findByRole("button", {
      name: /logs \(1\) for run refresh_run_city_chicago_1/i,
    });
    expect(logs).toHaveAttribute("aria-expanded", "false");
    expect(
      screen.queryByText(/dev parser created 4 review items/i),
    ).not.toBeVisible();
    await user.click(logs);
    expect(logs).toHaveAttribute("aria-expanded", "true");
    expect(
      screen.getByText(/dev parser created 4 review items/i),
    ).toBeVisible();
    expect(screen.getByText(/new event/i)).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /late shift control room/i }),
    ).toBeInTheDocument();
    const newEventActions = screen.getByRole("group", {
      name: /actions for late shift control room/i,
    });
    expect(within(newEventActions).getByRole("button", { name: /approve/i }))
      .toBeInTheDocument();
    expect(within(newEventActions).getByRole("button", { name: /reject/i }))
      .toBeInTheDocument();
    expect(screen.getByText(/proposed update/i)).toBeInTheDocument();
    expect(screen.getByText(/bunker signal/i)).toBeInTheDocument();
    expect(
      screen.getByRole("status", { name: /admin status/i }),
    ).toHaveTextContent(/^refresh succeeded$/i);
    expect(
      screen.getByText(/does not change enablement, trust, or confidence/i),
    ).toBeInTheDocument();
  });

  it("sends one refresh and keeps Run refresh pending until it answers, even after leaving the view", async () => {
    const user = userEvent.setup({ delay: null });
    let answerRefresh: (value: unknown) => void = () => {};
    const run = {
      id: "refresh_run_pending_click",
      status: "succeeded",
      startedAt: "2026-06-12T10:00:00.000Z",
      finishedAt: "2026-06-12T10:00:01.000Z",
      sourceTargetsChecked: 1,
      sourceTargetsFailed: 0,
      draftsCreated: 0,
      updatesProposed: 0,
      duplicatesFlagged: 0,
      staleTasksCreated: 0,
      errorSummary: null,
    };

    fetchMock.mockImplementation((url: string, init?: RequestInit) => {
      if (url === "/api/admin/catalog?city=chicago") {
        return Promise.resolve({ ok: true, json: async () => emptyCatalog });
      }
      if (url === "/api/admin/source-targets?city=chicago") {
        return Promise.resolve({ ok: true, json: async () => refreshSnapshot });
      }
      if (
        url === "/api/admin/refresh-runs?city=chicago" &&
        init?.method === "POST"
      ) {
        return new Promise((resolve) => {
          answerRefresh = resolve;
        });
      }
      if (url === "/api/admin/refresh-runs?city=chicago") {
        return Promise.resolve({
          ok: true,
          json: async () => ({
            runs: [],
            outcomesByRun: {},
            logsByRun: {},
            reviewItems: [],
          }),
        });
      }
      return Promise.reject(new Error(`Unexpected fetch ${url}`));
    });

    const { rerender } = render(
      <AdminShell>
        <AdminReviewQueue />
      </AdminShell>,
    );

    const runRefresh = await screen.findByRole("button", {
      name: /run refresh/i,
    });
    await user.click(runRefresh);
    await user.click(runRefresh);

    const pending = screen.getByRole("button", { name: /running refresh/i });
    expect(pending).toBeDisabled();

    rerender(
      <AdminShell>
        <p>Another view</p>
      </AdminShell>,
    );
    rerender(
      <AdminShell>
        <AdminReviewQueue />
      </AdminShell>,
    );

    expect(
      screen.getByRole("button", { name: /running refresh/i }),
    ).toBeDisabled();
    await user.click(screen.getByRole("button", { name: /running refresh/i }));

    const refreshPosts = () =>
      fetchMock.mock.calls.filter(
        ([url, init]) =>
          url === "/api/admin/refresh-runs?city=chicago" &&
          (init as RequestInit | undefined)?.method === "POST",
      );
    expect(refreshPosts()).toHaveLength(1);

    answerRefresh({
      ok: true,
      status: 201,
      json: async () => ({ run, outcomes: [], logs: [], reviewItems: [] }),
    });

    expect(
      await screen.findByRole("button", { name: /^run refresh$/i }),
    ).toBeEnabled();
    expect(refreshPosts()).toHaveLength(1);
  });

  it("identifies the active run when a manual refresh overlaps", async () => {
    const user = userEvent.setup({ delay: null });

    fetchMock.mockImplementation((url: string, init?: RequestInit) => {
      if (url === "/api/admin/catalog?city=chicago") {
        return Promise.resolve({ ok: true, json: async () => emptyCatalog });
      }
      if (url === "/api/admin/source-targets?city=chicago") {
        return Promise.resolve({ ok: true, json: async () => refreshSnapshot });
      }
      if (
        url === "/api/admin/refresh-runs?city=chicago" &&
        init?.method === "POST"
      ) {
        return Promise.resolve({
          ok: false,
          status: 409,
          json: async () => ({
            error: "Refresh already active",
            activeRunId: "refresh_run_city_chicago_active",
          }),
        });
      }
      if (url === "/api/admin/refresh-runs?city=chicago") {
        return Promise.resolve({
          ok: true,
          json: async () => ({
            runs: [],
            outcomesByRun: {},
            logsByRun: {},
            reviewItems: [],
          }),
        });
      }
      return Promise.reject(new Error(`Unexpected fetch ${url}`));
    });

    render(
      <AdminShell>
        <AdminReviewQueue />
      </AdminShell>,
    );

    await user.click(
      await screen.findByRole("button", { name: /run refresh/i }),
    );

    expect(
      await screen.findByRole("alert", { name: /admin error/i }),
    ).toHaveTextContent(
      /refresh already active.*refresh_run_city_chicago_active/i,
    );
    expect(
      screen.getByRole("button", { name: /^run refresh$/i }),
    ).toBeEnabled();
  });

  it("summarizes partial refresh runs in source terms", async () => {
    fetchMock.mockImplementation((url: string) => {
      if (url === "/api/admin/catalog?city=chicago") {
        return Promise.resolve({ ok: true, json: async () => emptyCatalog });
      }
      if (url === "/api/admin/source-targets?city=chicago") {
        return Promise.resolve({
          ok: true,
          json: async () => ({
            ...refreshSnapshot,
            targets: [
              refreshSnapshot.targets[0],
              {
                ...refreshSnapshot.targets[0],
                id: "source_target_radius_feed",
                url: "https://radius-chicago.com/feed/",
              },
              {
                ...refreshSnapshot.targets[0],
                id: "source_target_calendar",
                url: "https://calendar.test/chicago.ics",
              },
            ],
          }),
        });
      }
      if (url === "/api/admin/refresh-runs?city=chicago") {
        return Promise.resolve({
          ok: true,
          json: async () => ({
            runs: [
              {
                id: "refresh_run_partial",
                status: "partial",
                startedAt: "2026-07-26T10:00:00.000Z",
                finishedAt: "2026-07-26T10:00:03.000Z",
                sourceTargetsChecked: 3,
                sourceTargetsFailed: 1,
                draftsCreated: 1,
                updatesProposed: 0,
                duplicatesFlagged: 0,
                staleTasksCreated: 0,
                errorSummary: "Calendar fetch timed out",
              },
            ],
            outcomesByRun: {
              refresh_run_partial: [
                {
                  sourceTargetId: "source_target_smartbar_calendar",
                  status: "succeeded",
                  errorDetails: null,
                },
                {
                  sourceTargetId: "source_target_radius_feed",
                  status: "unchanged",
                  errorDetails: null,
                },
                {
                  sourceTargetId: "source_target_calendar",
                  status: "failed",
                  errorDetails: {
                    code: null,
                    message: "Calendar fetch timed out",
                  },
                },
              ],
            },
            logsByRun: {},
            reviewItems: [],
          }),
        });
      }
      return Promise.reject(new Error(`Unexpected fetch ${url}`));
    });

    render(
      <AdminShell>
        <AdminReviewQueue />
      </AdminShell>,
    );

    const runHistory = await screen.findByRole("region", {
      name: /refresh run history/i,
    });
    expect(
      within(runHistory).getByText(/2 of 3 sources succeeded/i),
    ).toBeInTheDocument();
  });

  it("shows the failed source target and its compact error", async () => {
    fetchMock.mockImplementation((url: string) => {
      if (url === "/api/admin/catalog?city=chicago") {
        return Promise.resolve({ ok: true, json: async () => emptyCatalog });
      }
      if (url === "/api/admin/source-targets?city=chicago") {
        return Promise.resolve({ ok: true, json: async () => refreshSnapshot });
      }
      if (url === "/api/admin/refresh-runs?city=chicago") {
        return Promise.resolve({
          ok: true,
          json: async () => ({
            runs: [
              {
                id: "refresh_run_failed_target",
                status: "partial",
                startedAt: "2026-07-26T10:00:00.000Z",
                finishedAt: "2026-07-26T10:00:03.000Z",
                sourceTargetsChecked: 1,
                sourceTargetsFailed: 1,
                draftsCreated: 0,
                updatesProposed: 0,
                duplicatesFlagged: 0,
                staleTasksCreated: 0,
                errorSummary: "1 source failed",
              },
            ],
            outcomesByRun: {
              refresh_run_failed_target: [
                {
                  sourceTargetId: "source_target_smartbar_calendar",
                  status: "failed",
                  errorDetails: {
                    code: "FETCH_TIMEOUT",
                    message: "Request timed out after 15 seconds",
                  },
                },
              ],
            },
            logsByRun: {},
            reviewItems: [],
          }),
        });
      }
      return Promise.reject(new Error(`Unexpected fetch ${url}`));
    });

    render(
      <AdminShell>
        <AdminReviewQueue />
      </AdminShell>,
    );

    const failedTarget = await screen.findByRole("listitem", {
      name: /^smartbarchicago\.com failed$/i,
    });
    expect(failedTarget).toHaveTextContent(/request timed out after 15 seconds/i);
    const targetLink = within(failedTarget).getByRole("link", {
      name: "smartbarchicago.com",
    });
    expect(targetLink).toHaveAttribute(
      "href",
      "https://smartbarchicago.com/calendar",
    );
    expect(targetLink).toHaveAttribute(
      "title",
      "https://smartbarchicago.com/calendar",
    );
    expect(targetLink).toHaveAttribute("target", "_blank");
  });

  it("names a failed source target that no longer exists by its ID", async () => {
    fetchMock.mockImplementation((url: string) => {
      if (url === "/api/admin/catalog?city=chicago") {
        return Promise.resolve({ ok: true, json: async () => emptyCatalog });
      }
      if (url === "/api/admin/source-targets?city=chicago") {
        return Promise.resolve({ ok: true, json: async () => refreshSnapshot });
      }
      if (url === "/api/admin/refresh-runs?city=chicago") {
        return Promise.resolve({
          ok: true,
          json: async () => ({
            runs: [
              {
                id: "refresh_run_removed_target",
                status: "failed",
                startedAt: "2026-07-26T10:00:00.000Z",
                finishedAt: "2026-07-26T10:00:03.000Z",
                sourceTargetsChecked: 1,
                sourceTargetsFailed: 1,
                draftsCreated: 0,
                updatesProposed: 0,
                duplicatesFlagged: 0,
                staleTasksCreated: 0,
                errorSummary: "1 source failed",
              },
            ],
            outcomesByRun: {
              refresh_run_removed_target: [
                {
                  sourceTargetId: "source_target_removed",
                  status: "failed",
                  errorDetails: { code: null, message: "Not found" },
                },
              ],
            },
            logsByRun: {},
            reviewItems: [],
          }),
        });
      }
      return Promise.reject(new Error(`Unexpected fetch ${url}`));
    });

    render(
      <AdminShell>
        <AdminReviewQueue />
      </AdminShell>,
    );

    const failedTarget = await screen.findByRole("listitem", {
      name: /removed source target source_target_removed failed/i,
    });
    expect(failedTarget).toHaveTextContent(/source_target_removed/);
    expect(failedTarget).toHaveTextContent(/not found/i);
    expect(within(failedTarget).queryByRole("link")).not.toBeInTheDocument();
  });

  it("shows target outcomes immediately after a manual refresh", async () => {
    const user = userEvent.setup({ delay: null });
    let refreshHistoryReads = 0;
    const run = {
      id: "refresh_run_manual_partial",
      status: "partial",
      startedAt: "2026-07-26T10:00:00.000Z",
      finishedAt: "2026-07-26T10:00:03.000Z",
      sourceTargetsChecked: 1,
      sourceTargetsFailed: 1,
      draftsCreated: 0,
      updatesProposed: 0,
      duplicatesFlagged: 0,
      staleTasksCreated: 0,
      errorSummary: "1 source failed",
    };
    const outcomes = [
      {
        sourceTargetId: "source_target_smartbar_calendar",
        status: "failed",
        errorDetails: {
          code: "FETCH_TIMEOUT",
          message: "Request timed out after 15 seconds",
        },
      },
    ];

    fetchMock.mockImplementation((url: string, init?: RequestInit) => {
      if (url === "/api/admin/catalog?city=chicago") {
        return Promise.resolve({ ok: true, json: async () => emptyCatalog });
      }
      if (url === "/api/admin/source-targets?city=chicago") {
        return Promise.resolve({ ok: true, json: async () => refreshSnapshot });
      }
      if (
        url === "/api/admin/refresh-runs?city=chicago" &&
        init?.method === "POST"
      ) {
        return Promise.resolve({
          ok: true,
          status: 201,
          json: async () => ({ run, outcomes, logs: [], reviewItems: [] }),
        });
      }
      if (url === "/api/admin/refresh-runs?city=chicago") {
        refreshHistoryReads += 1;
        if (refreshHistoryReads === 1) {
          return Promise.resolve({
            ok: true,
            json: async () => ({
              runs: [],
              outcomesByRun: {},
              logsByRun: {},
              reviewItems: [],
            }),
          });
        }
        return Promise.resolve({
          ok: false,
          status: 503,
          json: async () => ({ error: "Refresh history reload unavailable" }),
        });
      }
      return Promise.reject(new Error(`Unexpected fetch ${url}`));
    });

    render(
      <AdminShell>
        <AdminReviewQueue />
      </AdminShell>,
    );

    await user.click(
      await screen.findByRole("button", { name: /run refresh/i }),
    );

    const runHistory = screen.getByRole("region", {
      name: /refresh run history/i,
    });
    expect(
      within(runHistory).getByText(/0 of 1 sources succeeded/i),
    ).toBeInTheDocument();
    const failedTarget = within(runHistory).getByRole("listitem", {
      name: /smartbarchicago\.com failed/i,
    });
    expect(failedTarget).toHaveTextContent(/request timed out after 15 seconds/i);
    expect(
      await screen.findByRole("alert", { name: /admin error/i }),
    ).toHaveTextContent(
      /refresh partly succeeded.*the review data could not be reloaded/i,
    );
  });

  it("labels the three most recent runs with readable statuses and Chicago times", async () => {
    const baseRun = {
      sourceTargetsChecked: 2,
      sourceTargetsFailed: 0,
      draftsCreated: 3,
      updatesProposed: 1,
      duplicatesFlagged: 0,
      staleTasksCreated: 0,
      errorSummary: null,
    };
    fetchMock.mockImplementation((url: string) => {
      if (url === "/api/admin/catalog?city=chicago") {
        return Promise.resolve({ ok: true, json: async () => emptyCatalog });
      }
      if (url === "/api/admin/source-targets?city=chicago") {
        return Promise.resolve({ ok: true, json: async () => refreshSnapshot });
      }
      if (url === "/api/admin/refresh-runs?city=chicago") {
        return Promise.resolve({
          ok: true,
          json: async () => ({
            runs: [
              {
                ...baseRun,
                id: "refresh_run_queued",
                status: "pending",
                startedAt: null,
                finishedAt: null,
              },
              {
                ...baseRun,
                id: "refresh_run_running",
                status: "running",
                startedAt: "2026-07-26T15:30:00.000Z",
                finishedAt: null,
              },
              {
                ...baseRun,
                id: "refresh_run_done",
                status: "succeeded",
                startedAt: "2026-07-26T10:00:00.000Z",
                finishedAt: "2026-07-26T10:00:03.000Z",
              },
              {
                ...baseRun,
                id: "refresh_run_oldest",
                status: "failed",
                startedAt: "2026-07-20T10:00:00.000Z",
                finishedAt: "2026-07-20T10:00:03.000Z",
              },
            ],
            outcomesByRun: {},
            logsByRun: {},
            reviewItems: [],
          }),
        });
      }
      return Promise.reject(new Error(`Unexpected fetch ${url}`));
    });

    render(
      <AdminShell>
        <AdminReviewQueue />
      </AdminShell>,
    );

    const runHistory = await screen.findByRole("region", {
      name: /refresh run history/i,
    });
    const queued = await within(runHistory).findByRole("article", {
      name: /refresh_run_queued/i,
    });
    expect(queued).toHaveTextContent(/not started/i);
    expect(queued).toHaveTextContent(/not started yet/i);

    const running = within(runHistory).getByRole("article", {
      name: /refresh_run_running/i,
    });
    expect(running).toHaveTextContent(/running/i);
    expect(running).toHaveTextContent(
      /started sun, jul 26, 2026 \/ 10:30 am, not finished/i,
    );

    const done = within(runHistory).getByRole("article", {
      name: /refresh_run_done/i,
    });
    expect(done).toHaveTextContent(/succeeded/i);
    expect(done).toHaveTextContent(/finished sun, jul 26, 2026 \/ 5:00 am/i);
    expect(done).toHaveTextContent(/2 target \/ 3 new \/ 1 update/i);
    expect(done).not.toHaveTextContent(/2026-07-26T/);

    expect(
      within(runHistory).queryByRole("article", { name: /refresh_run_oldest/i }),
    ).not.toBeInTheDocument();
  });

  it("opens one run's logs without opening another's", async () => {
    const user = userEvent.setup({ delay: null });
    const run = (id: string) => ({
      id,
      status: "succeeded",
      startedAt: "2026-07-26T10:00:00.000Z",
      finishedAt: "2026-07-26T10:00:03.000Z",
      sourceTargetsChecked: 1,
      sourceTargetsFailed: 0,
      draftsCreated: 0,
      updatesProposed: 0,
      duplicatesFlagged: 0,
      staleTasksCreated: 0,
      errorSummary: null,
    });
    const log = (id: string, runId: string, message: string) => ({
      id,
      runId,
      level: "info",
      message,
      createdAt: "2026-07-26T10:00:01.000Z",
    });
    fetchMock.mockImplementation((url: string) => {
      if (url === "/api/admin/catalog?city=chicago") {
        return Promise.resolve({ ok: true, json: async () => emptyCatalog });
      }
      if (url === "/api/admin/source-targets?city=chicago") {
        return Promise.resolve({ ok: true, json: async () => refreshSnapshot });
      }
      if (url === "/api/admin/refresh-runs?city=chicago") {
        return Promise.resolve({
          ok: true,
          json: async () => ({
            runs: [run("refresh_run_newer"), run("refresh_run_older")],
            outcomesByRun: {},
            logsByRun: {
              refresh_run_newer: [
                log("log_a", "refresh_run_newer", "Fetched the calendar"),
                log("log_b", "refresh_run_newer", "Parsed 3 events"),
              ],
              refresh_run_older: [
                log("log_c", "refresh_run_older", "Calendar unchanged"),
              ],
            },
            reviewItems: [],
          }),
        });
      }
      return Promise.reject(new Error(`Unexpected fetch ${url}`));
    });

    render(
      <AdminShell>
        <AdminReviewQueue />
      </AdminShell>,
    );

    const newerLogs = await screen.findByRole("button", {
      name: /logs \(2\) for run refresh_run_newer/i,
    });
    const olderLogs = screen.getByRole("button", {
      name: /logs \(1\) for run refresh_run_older/i,
    });
    expect(newerLogs).toHaveAttribute("aria-expanded", "false");
    expect(olderLogs).toHaveAttribute("aria-expanded", "false");

    await user.click(newerLogs);

    expect(newerLogs).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByText(/parsed 3 events/i)).toBeVisible();
    expect(olderLogs).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByText(/calendar unchanged/i)).not.toBeVisible();
  });

  it("reads source health as spec-sheet figures, with a dash when there is no value", async () => {
    let refreshBody: unknown = {
      runs: [],
      outcomesByRun: {},
      logsByRun: {},
      reviewItems: [],
    };
    fetchMock.mockImplementation((url: string) => {
      if (url === "/api/admin/catalog?city=chicago") {
        return Promise.resolve({ ok: true, json: async () => emptyCatalog });
      }
      if (url === "/api/admin/source-targets?city=chicago") {
        return Promise.resolve({ ok: true, json: async () => refreshSnapshot });
      }
      if (url === "/api/admin/refresh-runs?city=chicago") {
        return Promise.resolve({ ok: true, json: async () => refreshBody });
      }
      return Promise.reject(new Error(`Unexpected fetch ${url}`));
    });

    const { unmount } = render(
      <AdminShell>
        <AdminReviewQueue />
      </AdminShell>,
    );

    const figures = async () => {
      const health = await screen.findByRole("region", {
        name: /^source health$/i,
      });
      await waitFor(() =>
        expect(within(health).getAllByRole("term")).toHaveLength(2),
      );
      return {
        health,
        terms: within(health)
          .getAllByRole("term")
          .map((term) => term.textContent),
        values: within(health)
          .getAllByRole("definition")
          .map((value) => value.textContent),
      };
    };

    const empty = await figures();
    expect(empty.terms).toEqual(["Last coverage", "Approval rate"]);
    expect(empty.values).toEqual(["—", "—"]);
    expect(empty.health).toHaveTextContent(
      /operational health .* does not change enablement, trust, or confidence/i,
    );
    unmount();

    const item = (id: string, status: string) => ({
      id,
      runId: "refresh_run_health",
      lane: "new-event",
      status,
      priority: 50,
      confidence: 80,
      normalizedDraft: { title: id },
    });
    refreshBody = {
      runs: [
        {
          id: "refresh_run_health",
          status: "succeeded",
          startedAt: "2026-07-26T10:00:00.000Z",
          finishedAt: "2026-07-26T10:00:03.000Z",
          sourceTargetsChecked: 1,
          sourceTargetsFailed: 0,
          draftsCreated: 0,
          updatesProposed: 0,
          duplicatesFlagged: 0,
          staleTasksCreated: 0,
          errorSummary: null,
        },
      ],
      outcomesByRun: {},
      logsByRun: {},
      reviewItems: [
        item("approved_1", "approved"),
        item("approved_2", "approved"),
        item("rejected_1", "rejected"),
        item("pending_1", "pending"),
      ],
    };
    render(
      <AdminShell>
        <AdminReviewQueue />
      </AdminShell>,
    );

    await waitFor(async () =>
      expect((await figures()).values).toEqual(["1/1", "67%"]),
    );
  });

  it("approves edits from the current draft form values", async () => {
    const user = userEvent.setup({ delay: null });
    const reviewItem = {
      id: "review_item_edit",
      runId: "refresh_run_city_chicago_1",
      lane: "new-event",
      status: "pending",
      priority: 80,
      confidence: 86,
      normalizedDraft: {
        title: "Original Warehouse Night",
        venueSlug: "smartbar",
        startsAt: "2026-06-13T22:00:00.000Z",
        styles: ["house"],
      },
      evidence: {
        sourceUrls: ["https://fixtures.test"],
        excerpts: [],
        contentHashes: [],
      },
    };
    const refreshBody = {
      runs: [],
      logsByRun: {},
      reviewItems: [reviewItem],
    };

    fetchMock.mockImplementation((url: string, init?: RequestInit) => {
      if (url === "/api/admin/catalog?city=chicago") {
        return Promise.resolve({ ok: true, json: async () => emptyCatalog });
      }
      if (url === "/api/admin/source-targets?city=chicago") {
        return Promise.resolve({ ok: true, json: async () => refreshSnapshot });
      }
      if (url === "/api/admin/refresh-runs?city=chicago") {
        return Promise.resolve({ ok: true, json: async () => refreshBody });
      }
      if (url === "/api/admin/review-items" && init?.method === "POST") {
        return Promise.resolve({
          ok: true,
          json: async () => ({
            reviewItem: { ...reviewItem, status: "approved" },
          }),
        });
      }
      return Promise.reject(new Error(`Unexpected fetch ${url}`));
    });

    render(
      <AdminShell>
        <AdminReviewQueue />
      </AdminShell>,
    );

    await user.click(await screen.findByText("Original Warehouse Night"));

    const editForm = screen.getByRole("form", {
      name: /edit original warehouse night/i,
    });
    const titleInput = within(editForm).getByLabelText("Title");
    await user.clear(titleInput);
    await user.type(titleInput, "Revised Warehouse Night");
    await user.click(
      within(editForm).getByRole("button", { name: /approve with edits/i }),
    );

    expect(fetchMock).toHaveBeenCalledWith(
      "/api/admin/review-items",
      expect.objectContaining({
        method: "POST",
        body: expect.stringContaining('"title":"Revised Warehouse Night"'),
      }),
    );
    expect(fetchMock).not.toHaveBeenCalledWith(
      "/api/admin/review-items",
      expect.objectContaining({
        method: "POST",
        body: expect.stringContaining('"title":"Original Warehouse Night"'),
      }),
    );
  });

  it("announces review decisions in plain words", async () => {
    const user = userEvent.setup({ delay: null });
    const pendingItem = (id: string, title: string) => ({
      id,
      runId: "refresh_run_city_chicago_1",
      lane: "new-event",
      status: "pending",
      priority: 80,
      confidence: 86,
      normalizedDraft: { title },
      evidence: { sourceUrls: [], excerpts: [], contentHashes: [] },
    });
    const refreshBody = {
      runs: [],
      logsByRun: {},
      reviewItems: [
        pendingItem("review_item_a", "Approve Me Night"),
        pendingItem("review_item_b", "Reject Me Night"),
      ],
    };
    let finishApproval: () => void = () => {};

    fetchMock.mockImplementation((url: string, init?: RequestInit) => {
      if (url === "/api/admin/catalog?city=chicago") {
        return Promise.resolve({ ok: true, json: async () => emptyCatalog });
      }
      if (url === "/api/admin/source-targets?city=chicago") {
        return Promise.resolve({ ok: true, json: async () => refreshSnapshot });
      }
      if (url === "/api/admin/refresh-runs?city=chicago") {
        return Promise.resolve({ ok: true, json: async () => refreshBody });
      }
      if (url === "/api/admin/review-items" && init?.method === "POST") {
        const reply = { ok: true, json: async () => ({ reviewItem: {} }) };
        if (String(init.body).includes('"action":"approve"')) {
          return new Promise((resolve) => {
            finishApproval = () => resolve(reply);
          });
        }
        return Promise.resolve(reply);
      }
      return Promise.reject(new Error(`Unexpected fetch ${url}`));
    });

    render(
      <AdminShell>
        <AdminReviewQueue />
      </AdminShell>,
    );

    const status = () => screen.getByRole("status", { name: /admin status/i });

    const approveActions = await screen.findByRole("group", {
      name: /actions for approve me night/i,
    });
    await user.click(
      within(approveActions).getByRole("button", { name: /approve/i }),
    );
    await waitFor(() =>
      expect(status()).toHaveTextContent(/^approving review item$/i),
    );
    finishApproval();
    await waitFor(() =>
      expect(status()).toHaveTextContent(/^review item approved$/i),
    );

    const rejectActions = screen.getByRole("group", {
      name: /actions for reject me night/i,
    });
    await user.click(
      within(rejectActions).getByRole("button", { name: /reject/i }),
    );
    const rejectForm = screen.getByRole("form", { name: /reject review item/i });
    await user.type(within(rejectForm).getByLabelText(/reason/i), "Not a real show");
    await user.click(within(rejectForm).getByRole("button", { name: /confirm/i }));

    await waitFor(() =>
      expect(status()).toHaveTextContent(/^review item rejected$/i),
    );
    expect(
      screen.getByRole("alert", { name: /admin error/i }),
    ).toBeEmptyDOMElement();
  });

  it("sorts upcoming review items ahead of past items and shows Chicago start time with a PAST badge", async () => {
    const pastStart = "2020-01-15T04:00:00.000Z"; // Tue, Jan 14, 2020 / 10:00 PM Chicago
    const soonStart = new Date(Date.now() + 2 * 86_400_000).toISOString();
    const laterStart = new Date(Date.now() + 10 * 86_400_000).toISOString();

    const reviewItems = [
      {
        id: "review_item_past",
        runId: "refresh_run_city_chicago_1",
        lane: "new-event",
        status: "pending",
        priority: 80,
        confidence: 85,
        normalizedDraft: {
          title: "Ancient Past Show",
          startsAt: pastStart,
        },
        evidence: { sourceUrls: ["https://fixtures.test"], excerpts: [], contentHashes: [] },
      },
      {
        id: "review_item_later",
        runId: "refresh_run_city_chicago_1",
        lane: "new-event",
        status: "pending",
        priority: 80,
        confidence: 90,
        normalizedDraft: {
          title: "Later Upcoming Show",
          startsAt: laterStart,
        },
        evidence: { sourceUrls: ["https://fixtures.test"], excerpts: [], contentHashes: [] },
      },
      {
        id: "review_item_soon",
        runId: "refresh_run_city_chicago_1",
        lane: "new-event",
        status: "pending",
        priority: 80,
        confidence: 88,
        normalizedDraft: {
          title: "Soonest Upcoming Show",
          startsAt: soonStart,
        },
        evidence: { sourceUrls: ["https://fixtures.test"], excerpts: [], contentHashes: [] },
      },
    ];

    fetchMock.mockImplementation((url: string) => {
      if (url === "/api/admin/catalog?city=chicago") {
        return Promise.resolve({ ok: true, json: async () => emptyCatalog });
      }
      if (url === "/api/admin/source-targets?city=chicago") {
        return Promise.resolve({ ok: true, json: async () => refreshSnapshot });
      }
      if (url === "/api/admin/refresh-runs?city=chicago") {
        return Promise.resolve({
          ok: true,
          json: async () => ({
            runs: [],
            logsByRun: {},
            outcomesByRun: {},
            reviewItems,
          }),
        });
      }
      return Promise.reject(new Error(`Unexpected fetch ${url}`));
    });

    render(
      <AdminShell>
        <AdminReviewQueue />
      </AdminShell>,
    );

    const newEventLane = await screen.findByRole("region", {
      name: /new event lane/i,
    });
    const rows = await within(newEventLane).findAllByRole("listitem");
    expect(rows).toHaveLength(3);
    expect(rows[0]).toHaveTextContent("Soonest Upcoming Show");
    expect(rows[1]).toHaveTextContent("Later Upcoming Show");
    expect(rows[2]).toHaveTextContent("Ancient Past Show");

    expect(rows[0]).not.toHaveTextContent(/\bpast\b/i);
    expect(rows[2]).toHaveTextContent(/\bpast\b/i);
    expect(rows[2]).toHaveTextContent(/Jan 14, 2020/i);
    expect(rows[2]).toHaveTextContent(/10:00 PM/i);
  });

  it("offers a one-click Reject expired action for past pending event items and reloads the queue", async () => {
    const user = userEvent.setup({ delay: null });
    const upcomingStart = new Date(Date.now() + 5 * 86_400_000).toISOString();
    let expiredCleared = false;

    const initialItems = [
      {
        id: "review_item_past_1",
        runId: "refresh_run_city_chicago_1",
        lane: "new-event",
        status: "pending",
        priority: 80,
        confidence: 85,
        normalizedDraft: {
          title: "Expired Event One",
          startsAt: "2020-01-10T03:00:00.000Z",
        },
        evidence: { sourceUrls: ["https://fixtures.test"], excerpts: [], contentHashes: [] },
      },
      {
        id: "review_item_past_2",
        runId: "refresh_run_city_chicago_1",
        lane: "proposed-update",
        status: "pending",
        priority: 70,
        confidence: 80,
        normalizedDraft: {
          title: "Expired Update Two",
          startsAt: "2020-02-10T03:00:00.000Z",
        },
        evidence: { sourceUrls: ["https://fixtures.test"], excerpts: [], contentHashes: [] },
      },
      {
        id: "review_item_stale_task",
        runId: "refresh_run_city_chicago_1",
        lane: "stale-task",
        status: "pending",
        priority: 10,
        confidence: 100,
        normalizedDraft: {
          title: "Catalog Stale Show",
          startsAt: "2020-01-01T03:00:00.000Z",
        },
        evidence: { sourceUrls: ["https://fixtures.test"], excerpts: [], contentHashes: [] },
      },
      {
        id: "review_item_upcoming",
        runId: "refresh_run_city_chicago_1",
        lane: "new-event",
        status: "pending",
        priority: 80,
        confidence: 90,
        normalizedDraft: {
          title: "Active Upcoming Show",
          startsAt: upcomingStart,
        },
        evidence: { sourceUrls: ["https://fixtures.test"], excerpts: [], contentHashes: [] },
      },
    ];

    fetchMock.mockImplementation((url: string, init?: RequestInit) => {
      if (url === "/api/admin/catalog?city=chicago") {
        return Promise.resolve({ ok: true, json: async () => emptyCatalog });
      }
      if (url === "/api/admin/source-targets?city=chicago") {
        return Promise.resolve({ ok: true, json: async () => refreshSnapshot });
      }
      if (url === "/api/admin/refresh-runs?city=chicago") {
        const items = expiredCleared
          ? initialItems.map((item) =>
              item.id.startsWith("review_item_past_")
                ? { ...item, status: "rejected", rejectionReason: "event-passed" }
                : item,
            )
          : initialItems;
        return Promise.resolve({
          ok: true,
          json: async () => ({
            runs: [],
            logsByRun: {},
            outcomesByRun: {},
            reviewItems: items,
          }),
        });
      }
      if (url === "/api/admin/review-items" && init?.method === "POST") {
        expiredCleared = true;
        return Promise.resolve({
          ok: true,
          json: async () => ({
            rejectedCount: 2,
            reviewItems: [],
          }),
        });
      }
      return Promise.reject(new Error(`Unexpected fetch ${url}`));
    });

    render(
      <AdminShell>
        <AdminReviewQueue />
      </AdminShell>,
    );

    const rejectExpiredButton = await screen.findByRole("button", {
      name: /reject expired \(2\)/i,
    });
    await user.click(rejectExpiredButton);

    expect(fetchMock).toHaveBeenCalledWith(
      "/api/admin/review-items",
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({ action: "reject-expired", city: "chicago" }),
      }),
    );

    expect(
      await screen.findByRole("status", { name: /admin status/i }),
    ).toHaveTextContent(/rejected 2 expired review items/i);
    expect(
      screen.queryByRole("button", { name: /reject expired/i }),
    ).not.toBeInTheDocument();
  });

  it("disables Reject expired while rejecting, sends one request, and keeps focus on failure", async () => {
    const user = userEvent.setup({ delay: null });
    let releaseReject: (value: unknown) => void = () => {};
    let postCount = 0;

    fetchMock.mockImplementation((url: string, init?: RequestInit) => {
      if (url === "/api/admin/catalog?city=chicago") {
        return Promise.resolve({ ok: true, json: async () => emptyCatalog });
      }
      if (url === "/api/admin/source-targets?city=chicago") {
        return Promise.resolve({ ok: true, json: async () => refreshSnapshot });
      }
      if (url === "/api/admin/refresh-runs?city=chicago") {
        return Promise.resolve({
          ok: true,
          json: async () => ({
            runs: [],
            logsByRun: {},
            outcomesByRun: {},
            reviewItems: [
              {
                id: "review_item_past",
                runId: "refresh_run_city_chicago_1",
                lane: "new-event",
                status: "pending",
                priority: 80,
                confidence: 85,
                normalizedDraft: {
                  title: "Expired Event",
                  startsAt: "2020-01-10T03:00:00.000Z",
                },
                evidence: { sourceUrls: [], excerpts: [], contentHashes: [] },
              },
            ],
          }),
        });
      }
      if (url === "/api/admin/review-items" && init?.method === "POST") {
        postCount += 1;
        return new Promise((resolve) => {
          releaseReject = resolve;
        });
      }
      return Promise.reject(new Error(`Unexpected fetch ${url}`));
    });

    render(
      <AdminShell>
        <AdminReviewQueue />
      </AdminShell>,
    );

    const button = await screen.findByRole("button", {
      name: /reject expired \(1\)/i,
    });
    await user.click(button);

    const pendingButton = screen.getByRole("button", { name: /rejecting…/i });
    expect(pendingButton).toBeDisabled();
    await user.click(pendingButton);
    expect(postCount).toBe(1);

    releaseReject({
      ok: false,
      status: 500,
      json: async () => ({ error: "Failed to reject expired review items" }),
    });

    expect(
      await screen.findByRole("alert", { name: /admin error/i }),
    ).toHaveTextContent(/failed to reject expired review items/i);
    const recoveredButton = screen.getByRole("button", {
      name: /reject expired \(1\)/i,
    });
    expect(recoveredButton).toBeEnabled();
    await waitFor(() => expect(recoveredButton).toHaveFocus());
  });
});
