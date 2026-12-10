import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import { navigationStub } from "@/test/navigation-stub";

import { AdminReviewQueue } from "./review/admin-review-queue";
import { AdminCatalog } from "./catalog/admin-catalog";
import { AdminSourceTargets } from "./sources/admin-source-targets";
import { AdminShell } from "./admin-shell";
import { adminSecretHeader, adminSecretStorageKey } from "./use-admin-session";

const fetchMock = vi.fn();

const catalogSnapshot = {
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
        url: "https://example.com/smartbar",
        lastVerifiedAt: "2026-05-15",
      },
      signals: [],
    },
  ],
  artists: [
    {
      id: "artist_posthuman",
      citySlug: "chicago",
      name: "Posthuman",
      slug: "posthuman",
      bio: "Acid and techno act.",
      styles: ["acid"],
      showcase: false,
      source: {
        id: "source_posthuman",
        title: "Posthuman source",
        url: "https://example.com/posthuman",
        lastVerifiedAt: "2026-05-15",
      },
      links: [
        {
          id: "link_posthuman_ra",
          artistSlug: "posthuman",
          kind: "resident-advisor",
          label: "Resident Advisor profile",
          url: "https://example.com/posthuman-ra",
          source: {
            id: "source_posthuman_ra",
            title: "Resident Advisor profile",
            url: "https://example.com/posthuman-ra",
            lastVerifiedAt: "2026-05-15",
          },
        },
      ],
    },
  ],
  events: [],
  sources: [],
};

const emptySources = { owners: [], targets: [], healthByTarget: {} };
const emptyRefreshRuns = {
  runs: [],
  logsByRun: {},
  outcomesByRun: {},
  reviewItems: [],
};

type ApiReply = { status?: number; body: unknown };

function respond({ status = 200, body }: ApiReply) {
  return Promise.resolve({
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  });
}

// A fake admin API. When `secret` is set, every request without that secret
// gets the real 401 reply.
function adminApi({
  secret,
  overrides = {},
}: {
  secret?: string;
  overrides?: Record<string, (init?: RequestInit) => ApiReply>;
} = {}) {
  return (url: string, init?: RequestInit) => {
    const headers = new Headers(init?.headers);
    if (secret && headers.get(adminSecretHeader) !== secret) {
      return respond({ status: 401, body: { error: "Admin secret required" } });
    }
    const method = init?.method ?? "GET";
    const override = overrides[`${method} ${url}`];
    if (override) return respond(override(init));
    if (url.startsWith("/api/admin/catalog")) return respond({ body: catalogSnapshot });
    if (url.startsWith("/api/admin/source-targets")) return respond({ body: emptySources });
    if (url.startsWith("/api/admin/refresh-runs")) return respond({ body: emptyRefreshRuns });
    return respond({ status: 404, body: { error: "Not found" } });
  };
}

function requestsTo(path: string) {
  return fetchMock.mock.calls.filter(([url]) => String(url).startsWith(path));
}

function secretSentWith(call: unknown[]) {
  return new Headers((call[1] as RequestInit | undefined)?.headers).get(
    adminSecretHeader,
  );
}

beforeEach(() => {
  fetchMock.mockReset();
  fetchMock.mockImplementation(adminApi());
  global.fetch = fetchMock;
  window.sessionStorage.clear();
});

beforeEach(() => {
});

afterEach(() => {
  vi.restoreAllMocks();
});


const sourceTarget = {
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
};

function reviewItem(id: string, status: "pending" | "approved" = "pending") {
  return {
    id,
    runId: "refresh_run_1",
    lane: "new-event",
    status,
    priority: 80,
    confidence: 86,
    normalizedDraft: { title: id },
    evidence: { sourceUrls: [], excerpts: [], contentHashes: [] },
  };
}

function countItem(label: string, value: number) {
  return screen.getByRole("listitem", { name: `${label}: ${value}` });
}

describe("AdminShell", () => {
  it("provides the shared frame around every admin view", async () => {
    navigationStub.pathname = "/admin";

    render(
      <AdminShell>
        <h1 tabIndex={-1}>Admin Catalog</h1>
      </AdminShell>,
    );

    await screen.findByRole("listitem", { name: /pending reviews: 0/i });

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

  it("marks only the current route in the admin nav", async () => {
    navigationStub.pathname = "/admin";
    const { rerender } = render(
      <AdminShell>
        <p>View</p>
      </AdminShell>,
    );

    await screen.findByRole("listitem", { name: /pending reviews: 0/i });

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

  it("moves focus to the new view heading only after a route change", async () => {
    navigationStub.pathname = "/admin";
    const { rerender } = render(
      <AdminShell>
        <h1 tabIndex={-1}>Admin Catalog</h1>
      </AdminShell>,
    );

    await screen.findByRole("listitem", { name: /pending reviews: 0/i });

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

  it("moves focus to the new view heading even when it mounts after a fallback", async () => {
    navigationStub.pathname = "/admin";
    const { rerender } = render(
      <AdminShell>
        <h1 tabIndex={-1}>Admin Catalog</h1>
      </AdminShell>,
    );

    await screen.findByRole("listitem", { name: /pending reviews: 0/i });

    navigationStub.pathname = "/admin/review";
    rerender(
      <AdminShell>
        <p role="status">Loading review queue</p>
      </AdminShell>,
    );

    rerender(
      <AdminShell>
        <h1 tabIndex={-1}>Review Queue</h1>
      </AdminShell>,
    );

    await waitFor(() =>
      expect(
        screen.getByRole("heading", { name: /^review queue$/i }),
      ).toHaveFocus(),
    );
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
    expect(await within(main).findByRole("form", { name: /^unlock admin$/i })).toBeInTheDocument();
  });

  it("unlocks once and keeps every admin route unlocked for the session", async () => {
    const user = userEvent.setup({ delay: null });
    fetchMock.mockImplementation(adminApi({ secret: "door-code" }));
    navigationStub.pathname = "/admin";

    const { rerender } = render(
      <AdminShell>
        <AdminCatalog />
      </AdminShell>,
    );

    const main = screen.getByRole("main");
    const unlock = await within(main).findByRole("form", { name: /unlock admin/i });
    await user.type(within(unlock).getByLabelText(/admin secret/i), "door-code");
    await user.click(within(unlock).getByRole("button", { name: /unlock/i }));

    expect(
      await within(main).findByRole("listitem", { name: /smartbar venue record/i }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("form", { name: /unlock admin/i }),
    ).not.toBeInTheDocument();
    expect(window.sessionStorage.getItem(adminSecretStorageKey)).toBe("door-code");

    navigationStub.pathname = "/admin/sources";
    rerender(
      <AdminShell>
        <AdminSourceTargets />
      </AdminShell>,
    );

    await waitFor(() =>
      expect(requestsTo("/api/admin/source-targets")).not.toHaveLength(0),
    );
    expect(
      requestsTo("/api/admin/source-targets").map(secretSentWith),
    ).toEqual([null, "door-code"]);
    expect(
      await screen.findByRole("heading", { name: /^sources$/i }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("form", { name: /unlock admin/i }),
    ).not.toBeInTheDocument();
  });

  it("checks a secret with the form disabled and lets a wrong one be retried", async () => {
    const user = userEvent.setup({ delay: null });
    const api = adminApi({ secret: "door-code" });
    const releaseChecks: (() => void)[] = [];
    fetchMock.mockImplementation((url: string, init?: RequestInit) => {
      if (new Headers(init?.headers).get(adminSecretHeader) === "wrong-code") {
        return new Promise((resolve) => {
          releaseChecks.push(() => resolve(api(url, init)));
        });
      }
      return api(url, init);
    });
    navigationStub.pathname = "/admin";

    render(
      <AdminShell>
        <AdminCatalog />
      </AdminShell>,
    );

    const unlock = await screen.findByRole("form", { name: /^unlock admin$/i });
    const secretInput = within(unlock).getByLabelText(/admin secret/i);
    const unlockButton = within(unlock).getByRole("button", { name: /unlock/i });
    expect(secretInput).toBeRequired();

    await user.type(secretInput, "wrong-code");
    await user.click(unlockButton);

    await waitFor(() => expect(unlockButton).toBeDisabled());
    expect(secretInput).toBeDisabled();

    releaseChecks.forEach((release) => release());

    expect(
      await screen.findByRole("alert", { name: /admin error/i }),
    ).toHaveTextContent(/admin secret was not accepted/i);
    await waitFor(() => expect(unlockButton).toBeEnabled());
    expect(secretInput).toBeEnabled();
    expect(window.sessionStorage.getItem(adminSecretStorageKey)).toBeNull();
    expect(
      screen.queryByRole("button", { name: /^lock$/i }),
    ).not.toBeInTheDocument();

    await user.clear(secretInput);
    await user.type(secretInput, "door-code");
    await user.click(unlockButton);

    expect(
      await screen.findByRole("listitem", { name: /smartbar venue record/i }),
    ).toBeInTheDocument();
    expect(screen.getByRole("alert", { name: /admin error/i })).toBeEmptyDOMElement();
  });

  it("locks a protected session from the footer and asks for the secret again", async () => {
    const user = userEvent.setup({ delay: null });
    window.sessionStorage.setItem(adminSecretStorageKey, "door-code");
    fetchMock.mockImplementation(adminApi({ secret: "door-code" }));
    navigationStub.pathname = "/admin";

    render(
      <AdminShell>
        <AdminCatalog />
      </AdminShell>,
    );

    expect(
      await screen.findByRole("listitem", { name: /smartbar venue record/i }),
    ).toBeInTheDocument();

    const footer = screen.getByRole("contentinfo");
    await user.click(within(footer).getByRole("button", { name: /^lock$/i }));

    expect(window.sessionStorage.getItem(adminSecretStorageKey)).toBeNull();
    expect(
      screen.queryByRole("listitem", { name: /smartbar venue record/i }),
    ).not.toBeInTheDocument();
    expect(
      await within(screen.getByRole("main")).findByRole("form", {
        name: /^unlock admin$/i,
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: /admin locked/i }),
    ).toHaveFocus();
    expect(requestsTo("/api/admin/catalog").map(secretSentWith)).toEqual([
      "door-code",
      null,
    ]);
    expect(
      within(footer).queryByRole("button", { name: /^lock$/i }),
    ).not.toBeInTheDocument();
  });

  it("reloads an unprotected deployment normally after Lock", async () => {
    const user = userEvent.setup({ delay: null });
    window.sessionStorage.setItem(adminSecretStorageKey, "door-code");
    fetchMock.mockImplementation(adminApi());
    navigationStub.pathname = "/admin";

    render(
      <AdminShell>
        <AdminCatalog />
      </AdminShell>,
    );

    await screen.findByRole("listitem", { name: /smartbar venue record/i });
    await user.click(screen.getByRole("button", { name: /^lock$/i }));

    expect(
      await screen.findByRole("listitem", { name: /smartbar venue record/i }),
    ).toBeInTheDocument();
    expect(requestsTo("/api/admin/catalog").map(secretSentWith)).toEqual([
      "door-code",
      null,
    ]);
    expect(
      screen.queryByRole("form", { name: /^unlock admin$/i }),
    ).not.toBeInTheDocument();
  });


  it("loads counts on unlock and hides them on Lock", async () => {
    const user = userEvent.setup({ delay: null });
    fetchMock.mockImplementation(adminApi({ secret: "door-code" }));
    navigationStub.pathname = "/admin";

    render(
      <AdminShell>
        <AdminCatalog />
      </AdminShell>,
    );

    const unlock = await screen.findByRole("form", { name: /^unlock admin$/i });
    expect(screen.queryByText("Catalog records")).not.toBeInTheDocument();

    await user.type(within(unlock).getByLabelText(/admin secret/i), "door-code");
    await user.click(within(unlock).getByRole("button", { name: /unlock/i }));

    expect(await countItem("Catalog records", 3)).toBeInTheDocument();

    const footer = screen.getByRole("contentinfo");
    await user.click(within(footer).getByRole("button", { name: /^lock$/i }));

    expect(screen.queryByText("Catalog records")).not.toBeInTheDocument();
    expect(screen.queryByText("Enabled sources")).not.toBeInTheDocument();
    expect(screen.queryByText("Pending reviews")).not.toBeInTheDocument();
  });

  it("offers Lock only while a secret is stored", async () => {
    fetchMock.mockImplementation(adminApi());
    navigationStub.pathname = "/admin";

    render(
      <AdminShell>
        <AdminCatalog />
      </AdminShell>,
    );

    await screen.findByRole("listitem", { name: /smartbar venue record/i });
    expect(
      screen.queryByRole("button", { name: /^lock$/i }),
    ).not.toBeInTheDocument();
  });


  it("orders the admin nav Catalog, Review Queue, Sources", async () => {
    navigationStub.pathname = "/admin/review";
    fetchMock.mockImplementation(adminApi());

    render(
      <AdminShell>
        <p>View</p>
      </AdminShell>,
    );

    await screen.findByRole("listitem", { name: /pending reviews: 0/i });

    const nav = screen.getByRole("navigation", { name: /admin navigation/i });
    expect(
      within(nav)
        .getAllByRole("link")
        .map((link) => link.getAttribute("href")),
    ).toEqual(["/admin", "/admin/review", "/admin/sources"]);
    expect(
      within(nav).getByRole("link", { name: /review queue/i }),
    ).toHaveAttribute("aria-current", "page");
  });

  it("shows the pending review count in the nav on every admin route", async () => {
    fetchMock.mockImplementation(
      adminApi({
        overrides: {
          "GET /api/admin/refresh-runs?city=chicago": () => ({
            body: {
              runs: [],
              logsByRun: {},
              outcomesByRun: {},
              reviewItems: [
                reviewItem("a"),
                reviewItem("b"),
                reviewItem("c"),
                reviewItem("d", "approved"),
              ],
            },
          }),
        },
      }),
    );
    navigationStub.pathname = "/admin";

    const { rerender } = render(
      <AdminShell>
        <p>View</p>
      </AdminShell>,
    );

    const link = await screen.findByRole("link", {
      name: "Review Queue, 3 pending reviews",
    });
    expect(link).toHaveAttribute("href", "/admin/review");
    expect(link).not.toHaveAttribute("aria-current");

    navigationStub.pathname = "/admin/sources";
    rerender(
      <AdminShell>
        <p>View</p>
      </AdminShell>,
    );

    expect(
      screen.getByRole("link", { name: "Review Queue, 3 pending reviews" }),
    ).toBeInTheDocument();
  });

  it("reads a single pending review in the singular", async () => {
    fetchMock.mockImplementation(
      adminApi({
        overrides: {
          "GET /api/admin/refresh-runs?city=chicago": () => ({
            body: {
              runs: [],
              logsByRun: {},
              outcomesByRun: {},
              reviewItems: [reviewItem("only")],
            },
          }),
        },
      }),
    );

    render(
      <AdminShell>
        <p>View</p>
      </AdminShell>,
    );

    expect(
      await screen.findByRole("link", {
        name: "Review Queue, 1 pending review",
      }),
    ).toBeInTheDocument();
  });

  it("leaves the pending count off the nav while it is loading or unavailable", async () => {
    fetchMock.mockImplementation((url: string, init?: RequestInit) => {
      if (url.startsWith("/api/admin/refresh-runs")) {
        return new Promise(() => {});
      }
      return adminApi()(url, init);
    });

    const { unmount } = render(
      <AdminShell>
        <p>View</p>
      </AdminShell>,
    );

    expect(
      screen.queryByRole("link", { name: /pending review/i }),
    ).not.toBeInTheDocument();
    unmount();

    fetchMock.mockImplementation(
      adminApi({
        overrides: {
          "GET /api/admin/refresh-runs?city=chicago": () => ({
            status: 500,
            body: { error: "Refresh runs unavailable" },
          }),
        },
      }),
    );

    render(
      <AdminShell>
        <p>View</p>
      </AdminShell>,
    );

    await screen.findByText("Enabled sources");
    expect(
      screen.getByRole("alert", { name: /admin error/i }),
    ).toBeEmptyDOMElement();
    expect(
      screen.queryByRole("link", { name: /pending review/i }),
    ).not.toBeInTheDocument();
  });

  it("loads refresh counts even when source targets fail to load", async () => {
    fetchMock.mockImplementation(
      adminApi({
        overrides: {
          "GET /api/admin/source-targets?city=chicago": () => ({
            status: 500,
            body: { error: "Source targets unavailable" },
          }),
          "GET /api/admin/refresh-runs?city=chicago": () => ({
            body: {
              runs: [],
              logsByRun: {},
              outcomesByRun: {},
              reviewItems: [reviewItem("still-loads")],
            },
          }),
        },
      }),
    );

    render(
      <AdminShell>
        <p>View</p>
      </AdminShell>,
    );

    expect(
      await screen.findByRole("link", {
        name: "Review Queue, 1 pending review",
      }),
    ).toBeInTheDocument();
    expect(countItem("Pending reviews", 1)).toBeInTheDocument();
    expect(countItem("Catalog records", 3)).toBeInTheDocument();
    expect(screen.queryByText("Enabled sources")).not.toBeInTheDocument();
    expect(
      screen.getByRole("alert", { name: /admin error/i }),
    ).toBeEmptyDOMElement();
  });

  it("shows live catalog records, enabled sources, and pending reviews in the masthead", async () => {
    fetchMock.mockImplementation(
      adminApi({
        overrides: {
          "GET /api/admin/catalog?city=chicago": () => ({
            body: {
              ...catalogSnapshot,
              sources: [
                {
                  id: "source_a",
                  title: "A listing",
                  url: "https://a.test",
                  lastVerifiedAt: "2026-05-15",
                },
                {
                  id: "source_b",
                  title: "B listing",
                  url: "https://b.test",
                  lastVerifiedAt: "2026-05-15",
                },
              ],
            },
          }),
          "GET /api/admin/source-targets?city=chicago": () => ({
            body: {
              owners: [],
              targets: [
                sourceTarget,
                { ...sourceTarget, id: "source_target_off", enabled: false },
              ],
              healthByTarget: {},
            },
          }),
          "GET /api/admin/refresh-runs?city=chicago": () => ({
            body: {
              runs: [],
              logsByRun: {},
              outcomesByRun: {},
              reviewItems: [
                reviewItem("a"),
                reviewItem("b"),
                reviewItem("c", "approved"),
              ],
            },
          }),
        },
      }),
    );

    render(
      <AdminShell>
        <p>View</p>
      </AdminShell>,
    );

    await screen.findByText("Catalog records");

    // One venue, one artist, one artist link — provenance entries are not
    // records and do not inflate the total.
    expect(countItem("Catalog records", 3)).toBeInTheDocument();
    expect(countItem("Enabled sources", 1)).toBeInTheDocument();
    expect(countItem("Pending reviews", 2)).toBeInTheDocument();
  });

  it("hides a count while its dataset is loading or failed instead of showing zero", async () => {
    fetchMock.mockImplementation((url: string, init?: RequestInit) => {
      if (url.startsWith("/api/admin/catalog")) {
        return new Promise(() => {});
      }
      return adminApi()(url, init);
    });

    const { unmount } = render(
      <AdminShell>
        <p>View</p>
      </AdminShell>,
    );

    expect(await screen.findByText("Enabled sources")).toBeInTheDocument();
    expect(screen.queryByText("Catalog records")).not.toBeInTheDocument();
    unmount();

    fetchMock.mockImplementation(
      adminApi({
        overrides: {
          "GET /api/admin/catalog?city=chicago": () => ({
            status: 500,
            body: { error: "Admin catalog unavailable" },
          }),
        },
      }),
    );

    render(
      <AdminShell>
        <p>View</p>
      </AdminShell>,
    );

    expect(await screen.findByText("Enabled sources")).toBeInTheDocument();
    expect(screen.queryByText("Catalog records")).not.toBeInTheDocument();
  });

  it("loads each dataset once and shares it across admin routes", async () => {
    fetchMock.mockImplementation(
      adminApi({
        overrides: {
          "GET /api/admin/refresh-runs?city=chicago": () => ({
            body: {
              runs: [],
              logsByRun: {},
              outcomesByRun: {},
              reviewItems: [reviewItem("Shared Queue Night")],
            },
          }),
        },
      }),
    );
    navigationStub.pathname = "/admin";

    const { rerender } = render(
      <AdminShell>
        <AdminCatalog />
      </AdminShell>,
    );

    await screen.findByRole("listitem", { name: /smartbar venue record/i });
    expect(requestsTo("/api/admin/catalog")).toHaveLength(1);
    expect(requestsTo("/api/admin/source-targets")).toHaveLength(1);
    expect(requestsTo("/api/admin/refresh-runs")).toHaveLength(1);

    navigationStub.pathname = "/admin/review";
    rerender(
      <AdminShell>
        <AdminReviewQueue />
      </AdminShell>,
    );

    expect(
      await screen.findByRole("heading", { name: /review queue/i }),
    ).toBeInTheDocument();
    // The lanes render from the review data the shell already loaded.
    expect(
      screen.getByRole("button", { name: /shared queue night/i }),
    ).toBeInTheDocument();
    expect(requestsTo("/api/admin/catalog")).toHaveLength(1);
    expect(requestsTo("/api/admin/source-targets")).toHaveLength(1);
    expect(requestsTo("/api/admin/refresh-runs")).toHaveLength(1);
  });

  it("moves focus to the Review Queue heading on navigation", async () => {
    fetchMock.mockImplementation(adminApi());
    navigationStub.pathname = "/admin";

    const { rerender } = render(
      <AdminShell>
        <AdminCatalog />
      </AdminShell>,
    );

    await screen.findByRole("listitem", { name: /smartbar venue record/i });

    navigationStub.pathname = "/admin/review";
    rerender(
      <AdminShell>
        <AdminReviewQueue />
      </AdminShell>,
    );

    expect(screen.getByRole("heading", { name: /review queue/i })).toHaveFocus();
  });

  it("updates the pending count when a review decision lands", async () => {
    const user = userEvent.setup({ delay: null });
    let approved = false;
    fetchMock.mockImplementation((url: string, init?: RequestInit) => {
      if (url.startsWith("/api/admin/catalog")) {
        return respond({ body: catalogSnapshot });
      }
      if (url.startsWith("/api/admin/source-targets")) {
        return respond({ body: emptySources });
      }
      if (url.startsWith("/api/admin/refresh-runs")) {
        return respond({
          body: {
            runs: [],
            logsByRun: {},
            outcomesByRun: {},
            reviewItems: approved
              ? [reviewItem("kept"), reviewItem("decided", "approved")]
              : [reviewItem("kept"), reviewItem("decided")],
          },
        });
      }
      if (url === "/api/admin/review-items" && init?.method === "POST") {
        approved = true;
        return respond({ body: { reviewItem: { status: "approved" } } });
      }
      return respond({ status: 404, body: { error: "Not found" } });
    });
    navigationStub.pathname = "/admin/review";

    render(
      <AdminShell>
        <AdminReviewQueue />
      </AdminShell>,
    );

    await screen.findByRole("link", {
      name: "Review Queue, 2 pending reviews",
    });
    expect(countItem("Pending reviews", 2)).toBeInTheDocument();

    const actions = screen.getAllByRole("group", { name: /actions for/i })[0];
    await user.click(within(actions).getByRole("button", { name: /approve/i }));

    expect(
      await screen.findByRole("link", {
        name: "Review Queue, 1 pending review",
      }),
    ).toBeInTheDocument();
    expect(countItem("Pending reviews", 1)).toBeInTheDocument();
  });

  it("keeps a view usable when another dataset fails to load", async () => {
    fetchMock.mockImplementation((url: string) => {
      if (url.startsWith("/api/admin/catalog")) {
        return respond({
          status: 500,
          body: { error: "Admin catalog unavailable" },
        });
      }
      if (url.startsWith("/api/admin/source-targets")) {
        return respond({
          body: {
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
            targets: [sourceTarget],
            healthByTarget: {},
          },
        });
      }
      return respond({
        body: { runs: [], logsByRun: {}, outcomesByRun: {}, reviewItems: [] },
      });
    });
    navigationStub.pathname = "/admin/sources";

    render(
      <AdminShell>
        <AdminSourceTargets />
      </AdminShell>,
    );

    expect(
      await screen.findByRole("listitem", {
        name: /smartbarchicago\.com\/calendar source target/i,
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("alert", { name: /admin error/i }),
    ).toBeEmptyDOMElement();
    expect(screen.queryByRole("listitem", { name: /catalog records/i })).not.toBeInTheDocument();
  });

  it("updates the catalog record count after a catalog change", async () => {
    const user = userEvent.setup({ delay: null });
    let linkDeleted = false;
    fetchMock.mockImplementation((url: string, init?: RequestInit) => {
      if (url.startsWith("/api/admin/catalog")) {
        if (init?.method === "DELETE") {
          linkDeleted = true;
          return respond({ body: { ok: true } });
        }
        return respond({
          body: linkDeleted
            ? {
                ...catalogSnapshot,
                artists: catalogSnapshot.artists.map((artist) => ({
                  ...artist,
                  links: [],
                })),
              }
            : catalogSnapshot,
        });
      }
      if (url.startsWith("/api/admin/source-targets")) {
        return respond({ body: emptySources });
      }
      return respond({
        body: { runs: [], logsByRun: {}, outcomesByRun: {}, reviewItems: [] },
      });
    });
    navigationStub.pathname = "/admin";

    render(
      <AdminShell>
        <AdminCatalog />
      </AdminShell>,
    );

    await screen.findByRole("listitem", { name: "Catalog records: 3" });

    const linkRow = screen.getByRole("listitem", {
      name: /resident advisor profile artist link record/i,
    });
    await user.click(
      within(linkRow).getByRole("button", { name: /^delete resident advisor/i }),
    );
    await user.click(
      within(linkRow).getByRole("button", {
        name: /^confirm delete resident advisor/i,
      }),
    );

    expect(
      await screen.findByRole("listitem", { name: "Catalog records: 2" }),
    ).toBeInTheDocument();
  });

  it("updates the enabled source count after a target toggle", async () => {
    const user = userEvent.setup({ delay: null });
    let disabled = false;
    fetchMock.mockImplementation((url: string, init?: RequestInit) => {
      if (url.startsWith("/api/admin/catalog")) {
        return respond({ body: catalogSnapshot });
      }
      if (url.startsWith("/api/admin/source-targets")) {
        if (init?.method === "PATCH") {
          disabled = true;
          return respond({ body: { ok: true } });
        }
        return respond({
          body: {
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
            targets: [{ ...sourceTarget, enabled: !disabled }],
            healthByTarget: {},
          },
        });
      }
      return respond({
        body: { runs: [], logsByRun: {}, outcomesByRun: {}, reviewItems: [] },
      });
    });
    navigationStub.pathname = "/admin/sources";

    render(
      <AdminShell>
        <AdminSourceTargets />
      </AdminShell>,
    );

    await screen.findByRole("listitem", { name: "Enabled sources: 1" });

    const targetRow = screen.getByRole("listitem", {
      name: /smartbarchicago\.com\/calendar source target/i,
    });
    await user.click(within(targetRow).getByRole("button", { name: /disable/i }));

    expect(
      await screen.findByRole("listitem", { name: "Enabled sources: 0" }),
    ).toBeInTheDocument();
  });

  it("updates the pending count after a refresh run", async () => {
    const user = userEvent.setup({ delay: null });
    let refreshed = false;
    const run = {
      id: "refresh_run_new_items",
      status: "succeeded",
      startedAt: "2026-07-26T10:00:00.000Z",
      finishedAt: "2026-07-26T10:00:03.000Z",
      sourceTargetsChecked: 1,
      sourceTargetsFailed: 0,
      draftsCreated: 2,
      updatesProposed: 0,
      duplicatesFlagged: 0,
      staleTasksCreated: 0,
      errorSummary: null,
    };
    fetchMock.mockImplementation((url: string, init?: RequestInit) => {
      if (url.startsWith("/api/admin/catalog")) {
        return respond({ body: catalogSnapshot });
      }
      if (url.startsWith("/api/admin/source-targets")) {
        return respond({ body: emptySources });
      }
      if (url.startsWith("/api/admin/refresh-runs")) {
        if (init?.method === "POST") {
          refreshed = true;
          return respond({
            status: 201,
            body: {
              run,
              logs: [],
              outcomes: [],
              reviewItems: [reviewItem("fresh_a"), reviewItem("fresh_b")],
            },
          });
        }
        return respond({
          body: {
            runs: refreshed ? [run] : [],
            logsByRun: {},
            outcomesByRun: {},
            reviewItems: refreshed
              ? [reviewItem("fresh_a"), reviewItem("fresh_b")]
              : [],
          },
        });
      }
      return respond({ status: 404, body: { error: "Not found" } });
    });
    navigationStub.pathname = "/admin/review";

    render(
      <AdminShell>
        <AdminReviewQueue />
      </AdminShell>,
    );

    await screen.findByRole("listitem", { name: "Pending reviews: 0" });
    await user.click(screen.getByRole("button", { name: /run refresh/i }));

    expect(
      await screen.findByRole("link", {
        name: "Review Queue, 2 pending reviews",
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("listitem", { name: "Pending reviews: 2" }),
    ).toBeInTheDocument();
  });

  describe("announcements", () => {
    const statusRegion = () => screen.getByRole("status", { name: /admin status/i });
    const errorRegion = () => screen.getByRole("alert", { name: /admin error/i });

    async function saveSmartbar(user: ReturnType<typeof userEvent.setup>) {
      const row = await screen.findByRole("listitem", {
        name: /smartbar venue record/i,
      });
      const edit = within(row).getByRole("button", { name: /^edit smartbar$/i });
      // A failed save leaves the editor open.
      if (edit.getAttribute("aria-expanded") === "false") await user.click(edit);
      const form = within(row).getByRole("form", { name: /edit smartbar/i });
      await user.click(within(form).getByRole("button", { name: /save changes/i }));
    }

    it("announces routine changes politely, naming the record and action", async () => {
      const user = userEvent.setup({ delay: null });
      fetchMock.mockImplementation(
        adminApi({
          overrides: {
            "PATCH /api/admin/catalog": () => ({ body: { ok: true } }),
            "DELETE /api/admin/catalog": () => ({ body: { ok: true } }),
          },
        }),
      );
      navigationStub.pathname = "/admin";

      render(
        <AdminShell>
          <AdminCatalog />
        </AdminShell>,
      );

      await saveSmartbar(user);
      await waitFor(() => expect(statusRegion()).toHaveTextContent(/^venue saved$/i));
      expect(errorRegion()).toBeEmptyDOMElement();

      const linkRow = screen.getByRole("listitem", {
        name: /resident advisor profile artist link record/i,
      });
      await user.click(
        within(linkRow).getByRole("button", { name: /^delete resident advisor/i }),
      );
      await user.click(
        within(linkRow).getByRole("button", {
          name: /^confirm delete resident advisor/i,
        }),
      );

      await waitFor(() =>
        expect(statusRegion()).toHaveTextContent(/^artist link deleted$/i),
      );
      expect(statusRegion()).not.toHaveTextContent(/saved/i);
      expect(errorRegion()).toBeEmptyDOMElement();
    });

    it("alerts on a failed action and clears it when the next action starts", async () => {
      const user = userEvent.setup({ delay: null });
      let patches = 0;
      fetchMock.mockImplementation(
        adminApi({
          overrides: {
            "PATCH /api/admin/catalog": () =>
              ++patches === 1
                ? { status: 400, body: { error: "Source URL must be a valid URL" } }
                : { body: { ok: true } },
          },
        }),
      );
      navigationStub.pathname = "/admin";

      render(
        <AdminShell>
          <AdminCatalog />
        </AdminShell>,
      );

      await saveSmartbar(user);
      await waitFor(() =>
        expect(errorRegion()).toHaveTextContent(/source url must be a valid url/i),
      );
      expect(statusRegion()).toBeEmptyDOMElement();

      await saveSmartbar(user);
      await waitFor(() => expect(statusRegion()).toHaveTextContent(/^venue saved$/i));
      expect(errorRegion()).toBeEmptyDOMElement();
    });

    it("clears old messages when the route changes", async () => {
      const user = userEvent.setup({ delay: null });
      fetchMock.mockImplementation(
        adminApi({
          overrides: {
            "PATCH /api/admin/catalog": () => ({
              status: 400,
              body: { error: "Source URL must be a valid URL" },
            }),
          },
        }),
      );
      navigationStub.pathname = "/admin";

      const { rerender } = render(
        <AdminShell>
          <AdminCatalog />
        </AdminShell>,
      );

      await saveSmartbar(user);
      await waitFor(() =>
        expect(errorRegion()).toHaveTextContent(/source url must be a valid url/i),
      );

      // A view that announces nothing of its own still starts with no messages.
      navigationStub.pathname = "/admin/sources";
      rerender(
        <AdminShell>
          <h1 tabIndex={-1}>Source Targets</h1>
        </AdminShell>,
      );

      expect(errorRegion()).toBeEmptyDOMElement();
      expect(statusRegion()).toBeEmptyDOMElement();
    });

    it("reports a 401 during an action as an alert and shows the unlock form", async () => {
      const user = userEvent.setup({ delay: null });
      fetchMock.mockImplementation(
        adminApi({
          overrides: {
            "PATCH /api/admin/catalog": () => ({
              status: 401,
              body: { error: "Admin secret required" },
            }),
          },
        }),
      );
      navigationStub.pathname = "/admin";

      render(
        <AdminShell>
          <AdminCatalog />
        </AdminShell>,
      );

      await saveSmartbar(user);

      await waitFor(() =>
        expect(errorRegion()).toHaveTextContent(/admin secret required/i),
      );
      expect(statusRegion()).toBeEmptyDOMElement();
      expect(
        within(screen.getByRole("main")).getByRole("form", { name: /^unlock admin$/i }),
      ).toBeInTheDocument();
      expect(
        screen.getByRole("heading", { name: /admin locked/i }),
      ).toHaveFocus();
    });
  });

  describe("session edge cases", () => {
    it("accepts a correct secret even when one admin read fails for another reason", async () => {
      const user = userEvent.setup({ delay: null });
      fetchMock.mockImplementation(
        adminApi({
          secret: "door-code",
          overrides: {
            "GET /api/admin/refresh-runs?city=chicago": () => ({
              status: 500,
              body: { error: "Refresh runs unavailable" },
            }),
          },
        }),
      );
      navigationStub.pathname = "/admin/sources";

      render(
        <AdminShell>
          <AdminSourceTargets />
        </AdminShell>,
      );

      const unlock = await screen.findByRole("form", { name: /^unlock admin$/i });
      await user.type(within(unlock).getByLabelText(/admin secret/i), "door-code");
      await user.click(within(unlock).getByRole("button", { name: /unlock/i }));

      await waitFor(() =>
        expect(
          screen.queryByRole("form", { name: /^unlock admin$/i }),
        ).not.toBeInTheDocument(),
      );
      expect(window.sessionStorage.getItem(adminSecretStorageKey)).toBe("door-code");
      expect(
        screen.getByRole("alert", { name: /admin error/i }),
      ).toBeEmptyDOMElement();
    });

    it("does not submit a blank secret", async () => {
      const user = userEvent.setup({ delay: null });
      fetchMock.mockImplementation(adminApi({ secret: "door-code" }));
      navigationStub.pathname = "/admin";

      render(
        <AdminShell>
          <AdminCatalog />
        </AdminShell>,
      );

      const unlock = await screen.findByRole("form", { name: /^unlock admin$/i });
      const requestsBefore = fetchMock.mock.calls.length;
      await user.type(within(unlock).getByLabelText(/admin secret/i), "   ");
      await user.click(within(unlock).getByRole("button", { name: /unlock/i }));

      expect(
        await screen.findByRole("alert", { name: /admin error/i }),
      ).toHaveTextContent(/enter the admin secret/i);
      expect(fetchMock.mock.calls).toHaveLength(requestsBefore);
    });

    it("keeps the session locked when Lock is pressed during an unlock check", async () => {
      const user = userEvent.setup({ delay: null });
      window.sessionStorage.setItem(adminSecretStorageKey, "old-code");
      const api = adminApi({ secret: "door-code" });
      let releaseCheck: () => void = () => {};
      fetchMock.mockImplementation((url: string, init?: RequestInit) => {
        if (new Headers(init?.headers).get(adminSecretHeader) === "door-code") {
          return new Promise((resolve) => {
            releaseCheck = () => resolve(api(url, init));
          });
        }
        return api(url, init);
      });
      navigationStub.pathname = "/admin";

      render(
        <AdminShell>
          <AdminCatalog />
        </AdminShell>,
      );

      const unlock = await screen.findByRole("form", { name: /^unlock admin$/i });
      await user.type(within(unlock).getByLabelText(/admin secret/i), "door-code");
      await user.click(within(unlock).getByRole("button", { name: /unlock/i }));
      await user.click(screen.getByRole("button", { name: /^lock$/i }));
      releaseCheck();

      await waitFor(() =>
        expect(
          screen.getByRole("status", { name: /admin status/i }),
        ).toHaveTextContent(/admin secret required/i),
      );
      expect(window.sessionStorage.getItem(adminSecretStorageKey)).toBeNull();
      expect(
        screen.getByRole("form", { name: /^unlock admin$/i }),
      ).toBeInTheDocument();
      expect(
        screen.queryByRole("listitem", { name: /smartbar venue record/i }),
      ).not.toBeInTheDocument();
    });

    it("does not announce a save that finishes after Lock", async () => {
      const user = userEvent.setup({ delay: null });
      window.sessionStorage.setItem(adminSecretStorageKey, "door-code");
      const api = adminApi({
        overrides: { "PATCH /api/admin/catalog": () => ({ body: { ok: true } }) },
      });
      let releaseSave: () => void = () => {};
      fetchMock.mockImplementation((url: string, init?: RequestInit) => {
        if (init?.method === "PATCH") {
          return new Promise((resolve) => {
            releaseSave = () => resolve(api(url, init));
          });
        }
        return api(url, init);
      });
      navigationStub.pathname = "/admin";

      render(
        <AdminShell>
          <AdminCatalog />
        </AdminShell>,
      );

      const row = await screen.findByRole("listitem", {
        name: /smartbar venue record/i,
      });
      await user.click(within(row).getByRole("button", { name: /^edit smartbar$/i }));
      const form = within(row).getByRole("form", { name: /edit smartbar/i });
      await user.click(within(form).getByRole("button", { name: /save changes/i }));
      await user.click(screen.getByRole("button", { name: /^lock$/i }));

      const status = screen.getByRole("status", { name: /admin status/i });
      await waitFor(() =>
        expect(status).toHaveTextContent(/^admin data ready$/i),
      );
      await act(async () => {
        releaseSave();
        await new Promise((resolve) => setTimeout(resolve, 50));
      });

      expect(status).toHaveTextContent(/^admin data ready$/i);
      expect(status).not.toHaveTextContent(/venue saved/i);
    });
  });
});

