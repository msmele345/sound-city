import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import { navigationStub } from "@/test/navigation-stub";

import { AdminSourceTargets } from "./admin/sources/admin-source-targets";
import { AdminShell } from "./admin/admin-shell";

const fetchMock = vi.fn();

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
  vi.spyOn(window, "confirm").mockReturnValue(true);
  window.sessionStorage.clear();
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("AdminSourceTargets", () => {
  it("shares admin navigation with the shell and marks Sources current", async () => {
    navigationStub.pathname = "/admin/sources";
    fetchMock.mockResolvedValue({ ok: true, json: async () => refreshSnapshot });

    render(
      <AdminShell>
        <AdminSourceTargets allowDevParser={false} />
      </AdminShell>,
    );

    await screen.findByRole("heading", { name: /source targets/i });

    const nav = screen.getByRole("navigation", { name: /admin navigation/i });

    expect(within(nav).getByRole("link", { name: /sources/i })).toHaveAttribute(
      "aria-current",
      "page",
    );
    expect(
      within(nav).getByRole("link", { name: /catalog/i }),
    ).not.toHaveAttribute("aria-current");
    expect(within(nav).getByRole("link", { name: /catalog/i })).toHaveAttribute(
      "href",
      "/admin",
    );
  });

  it("unlocks protected refresh source requests with a maintainer secret", async () => {
    const user = userEvent.setup();
    fetchMock.mockImplementation((_url: string, init?: RequestInit) => {
      const headers = new Headers(init?.headers);
      if (headers.get("x-sound-city-admin-secret") !== "phase-two-secret") {
        return Promise.resolve({
          ok: false,
          status: 401,
          json: async () => ({ error: "Admin secret required" }),
        });
      }
      return Promise.resolve({ ok: true, json: async () => refreshSnapshot });
    });

    render(
      <AdminShell>
        <AdminSourceTargets allowDevParser={false} />
      </AdminShell>,
    );

    expect(
      await screen.findByRole("status", { name: /admin status/i }),
    ).toHaveTextContent(/admin secret required/i);

    const unlockForm = screen.getByRole("form", {
      name: /^unlock admin$/i,
    });
    await user.type(
      within(unlockForm).getByLabelText(/admin secret/i),
      "phase-two-secret",
    );
    await user.click(
      within(unlockForm).getByRole("button", { name: /unlock admin/i }),
    );

    expect(
      await screen.findByRole("heading", { name: /targets by owner/i }),
    ).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/admin/source-targets?city=chicago",
      expect.objectContaining({
        headers: expect.objectContaining({
          "x-sound-city-admin-secret": "phase-two-secret",
        }),
      }),
    );
  });

  it("groups targets under their owner and hides the dev-static parser outside local/test", async () => {
    fetchMock.mockResolvedValue({ ok: true, json: async () => refreshSnapshot });

    render(
      <AdminShell>
        <AdminSourceTargets allowDevParser={false} />
      </AdminShell>,
    );

    const ownerSection = await screen.findByRole("region", {
      name: /smartbar source owner/i,
    });
    expect(
      within(ownerSection).getByText(/venue \/ 1 target/i),
    ).toBeInTheDocument();
    expect(
      within(ownerSection).getByText("https://smartbarchicago.com/calendar"),
    ).toBeInTheDocument();

    const createTarget = screen.getByRole("form", {
      name: /create source target/i,
    });
    const parserSelect = within(createTarget).getByLabelText(/parser strategy/i);
    const options = within(parserSelect).getAllByRole("option").map(
      (option) => (option as HTMLOptionElement).value,
    );
    expect(options).toContain("venue-calendar");
    expect(options).toContain("rss-event-feed");
    expect(options).not.toContain("dev-static");
  });

  it("hides the create-target form until a source owner exists", async () => {
    fetchMock.mockResolvedValue({
      ok: true,
      json: async () => ({ owners: [], targets: [] }),
    });

    render(
      <AdminShell>
        <AdminSourceTargets allowDevParser={false} />
      </AdminShell>,
    );

    expect(
      await screen.findByText(/create a source owner first/i),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("form", { name: /create source target/i }),
    ).not.toBeInTheDocument();
    // The owner form stays available so an owner can be created.
    expect(
      screen.getByRole("form", { name: /create source owner/i }),
    ).toBeInTheDocument();
  });

  it("offers the dev-static parser when allowed", async () => {
    fetchMock.mockResolvedValue({ ok: true, json: async () => refreshSnapshot });

    render(
      <AdminShell>
        <AdminSourceTargets allowDevParser />
      </AdminShell>,
    );

    const createTarget = await screen.findByRole("form", {
      name: /create source target/i,
    });
    const parserSelect = within(createTarget).getByLabelText(/parser strategy/i);
    const options = within(parserSelect).getAllByRole("option").map(
      (option) => (option as HTMLOptionElement).value,
    );
    expect(options).toContain("dev-static");
  });

  it("keeps an existing dev-static target selectable when the parser is gated off", async () => {
    fetchMock.mockResolvedValue({
      ok: true,
      json: async () => ({
        ...refreshSnapshot,
        targets: [
          { ...refreshSnapshot.targets[0], parserStrategy: "dev-static" },
        ],
      }),
    });

    render(
      <AdminShell>
        <AdminSourceTargets allowDevParser={false} />
      </AdminShell>,
    );

    const targetRow = await screen.findByRole("listitem", {
      name: /smartbarchicago\.com\/calendar source target/i,
    });
    const parserSelect = within(targetRow).getByLabelText(
      /parser strategy/i,
    ) as HTMLSelectElement;
    const options = within(parserSelect).getAllByRole("option").map(
      (option) => (option as HTMLOptionElement).value,
    );

    expect(options).toContain("dev-static");
    expect(parserSelect.value).toBe("dev-static");
  });

  it("toggles a target's enabled state", async () => {
    const user = userEvent.setup();
    fetchMock.mockImplementation((_url: string, init?: RequestInit) => {
      if (!init?.method) {
        return Promise.resolve({ ok: true, json: async () => refreshSnapshot });
      }
      return Promise.resolve({ ok: true, json: async () => ({ ok: true }) });
    });

    render(
      <AdminShell>
        <AdminSourceTargets allowDevParser={false} />
      </AdminShell>,
    );

    const targetRow = await screen.findByRole("listitem", {
      name: /smartbarchicago\.com\/calendar source target/i,
    });
    await user.click(within(targetRow).getByRole("button", { name: /disable/i }));

    expect(fetchMock).toHaveBeenCalledWith(
      "/api/admin/source-targets",
      expect.objectContaining({
        method: "PATCH",
        body: expect.stringContaining('"enabled":false'),
      }),
    );
  });

  it("runs a manual refresh and shows run logs with review lanes", async () => {
    const user = userEvent.setup();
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
        <AdminSourceTargets allowDevParser />
      </AdminShell>,
    );

    await user.click(
      await screen.findByRole("button", { name: /run refresh/i }),
    );

    expect(fetchMock).toHaveBeenCalledWith(
      "/api/admin/refresh-runs?city=chicago",
      expect.objectContaining({ method: "POST" }),
    );
    expect(await screen.findByText(/dev parser created 4 review items/i)).toBeInTheDocument();
    expect(screen.getByText(/new event/i)).toBeInTheDocument();
    const newEventTitle = screen.getByRole("button", {
      name: /late shift control room/i,
    });
    expect(newEventTitle).toHaveClass("block", "w-full", "truncate");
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
  });

  it("identifies the active run when a manual refresh overlaps", async () => {
    const user = userEvent.setup();

    fetchMock.mockImplementation((url: string, init?: RequestInit) => {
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
        <AdminSourceTargets allowDevParser={false} />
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
  });

  it("summarizes partial refresh runs in source terms", async () => {
    fetchMock.mockImplementation((url: string) => {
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
        <AdminSourceTargets allowDevParser={false} />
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
        <AdminSourceTargets allowDevParser={false} />
      </AdminShell>,
    );

    const failedTarget = await screen.findByRole("listitem", {
      name: /smartbarchicago\.com\/calendar failed target/i,
    });
    expect(failedTarget).toHaveTextContent(/request timed out after 15 seconds/i);
  });

  it("shows an operational warning after one consecutive source failure", async () => {
    fetchMock.mockImplementation((url: string) => {
      if (url === "/api/admin/source-targets?city=chicago") {
        return Promise.resolve({
          ok: true,
          json: async () => ({
            ...refreshSnapshot,
            healthByTarget: {
              source_target_smartbar_calendar: {
                status: "healthy",
                consecutiveFailures: 1,
                consecutiveSuccesses: 0,
                warning: "1 consecutive source failure",
              },
            },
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
        <AdminSourceTargets allowDevParser={false} />
      </AdminShell>,
    );

    expect(
      await screen.findByRole("status", {
        name: /smartbarchicago\.com\/calendar health warning/i,
      }),
    ).toHaveTextContent(/warning.*1 consecutive source failure/i);
    expect(
      screen.getByText(/does not change enablement, trust, or confidence/i),
    ).toBeInTheDocument();
  });

  it("shows target outcomes immediately after a manual refresh", async () => {
    const user = userEvent.setup();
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
        <AdminSourceTargets allowDevParser={false} />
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
      name: /smartbarchicago\.com\/calendar failed target/i,
    });
    expect(failedTarget).toHaveTextContent(/request timed out after 15 seconds/i);
  });

  it("approves edits from the current draft form values", async () => {
    const user = userEvent.setup();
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
        <AdminSourceTargets allowDevParser />
      </AdminShell>,
    );

    await user.click(await screen.findByText("Original Warehouse Night"));

    const editForm = screen.getByRole("form", {
      name: /edit original warehouse night/i,
    });
    const titleInput = within(editForm).getByLabelText("title");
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
    const user = userEvent.setup();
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
        <AdminSourceTargets allowDevParser />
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
        <AdminSourceTargets allowDevParser={false} />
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
    const user = userEvent.setup();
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
        <AdminSourceTargets allowDevParser={false} />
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
});
