import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import { navigationStub } from "@/test/navigation-stub";

import { AdminShell } from "../admin-shell";
import { AdminSourceTargets } from "./admin-source-targets";

const fetchMock = vi.fn();

type Owner = ReturnType<typeof makeOwner>;
type Target = ReturnType<typeof makeTarget>;
type HealthSummary = {
  status: "healthy" | "degraded" | "failing";
  consecutiveFailures: number;
  consecutiveSuccesses: number;
  warning: string | null;
};
type SourcesBody = {
  owners: Owner[];
  targets: Target[];
  healthByTarget: Record<string, HealthSummary>;
};

function makeOwner(
  id: string,
  name: string,
  kind = "venue",
) {
  return {
    id,
    cityId: "city_chicago",
    name,
    slug: name.toLowerCase().replace(/\s+/g, "-"),
    kind,
    notes: "",
  };
}

function makeTarget(overrides: Record<string, unknown> = {}) {
  return {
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
    ...overrides,
  };
}

function reply(body: unknown, status = 200) {
  return Promise.resolve({
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  });
}

function mockDirectoryApi(
  initial: Partial<SourcesBody> = {},
  options: {
    holdPatch?: boolean;
    failPatch?: boolean;
    failReloadAfterPatch?: boolean;
  } = {},
) {
  let sources: SourcesBody = {
    owners: [],
    targets: [],
    healthByTarget: {},
    ...initial,
  };
  let patched = false;
  const release: { current: () => void } = { current: () => {} };

  const handler = (url: string, init?: RequestInit) => {
    if (url.startsWith("/api/admin/catalog")) {
      return reply({ venues: [], artists: [], events: [], sources: [] });
    }
    if (url.startsWith("/api/admin/refresh-runs")) {
      return reply({ runs: [], logsByRun: {}, outcomesByRun: {}, reviewItems: [] });
    }
    if (url.startsWith("/api/admin/source-targets")) {
      if (init?.method === "PATCH") {
        if (options.failPatch) {
          return reply({ error: "Source target toggle refused" }, 500);
        }
        const { id, input } = JSON.parse(String(init.body)) as {
          entity: string;
          id: string;
          input: Partial<Target>;
        };
        const commit = () => {
          sources = {
            ...sources,
            targets: sources.targets.map((target) =>
              target.id === id ? { ...target, ...input } : target,
            ),
          };
          patched = true;
          return reply({ ok: true });
        };
        if (options.holdPatch) {
          return new Promise((resolve) => {
            release.current = () => resolve(commit());
          });
        }
        return commit();
      }
      if (patched && options.failReloadAfterPatch) {
        return reply({ error: "Source targets unavailable" }, 500);
      }
      return reply(sources);
    }
    return Promise.reject(new Error(`Unexpected fetch ${url}`));
  };

  fetchMock.mockImplementation(handler);
  return { release };
}

function patchCalls() {
  return fetchMock.mock.calls
    .filter(([, init]) => (init as RequestInit | undefined)?.method === "PATCH")
    .map(([, init]) => JSON.parse(String((init as RequestInit).body)) as {
      entity: string;
      id: string;
      input: Record<string, unknown>;
    });
}

const statusRegion = () => screen.getByRole("status", { name: /admin status/i });
const errorRegion = () => screen.getByRole("alert", { name: /admin error/i });

async function renderSources() {
  navigationStub.pathname = "/admin/sources";
  render(
    <AdminShell>
      <AdminSourceTargets allowDevParser={false} />
    </AdminShell>,
  );
  await screen.findByRole("heading", { name: /^targets by owner$/i });
}

beforeEach(() => {
  fetchMock.mockReset();
  global.fetch = fetchMock;
  window.sessionStorage.clear();
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("Targets by Owner grouping, counts, and empty states", () => {
  it("groups targets by owner with readable owner types and singular/plural target counts, and shows an empty message for owners with no targets", async () => {
    const smartbar = makeOwner("owner_smartbar", "smartbar", "venue");
    const ra = makeOwner("owner_ra", "Resident Advisor", "listing-platform");
    const emptyBottle = makeOwner("owner_bottle", "Empty Bottle", "promoter");
    mockDirectoryApi({
      owners: [smartbar, ra, emptyBottle],
      targets: [
        makeTarget({
          id: "t1",
          ownerId: "owner_smartbar",
          url: "https://smartbarchicago.com/calendar",
        }),
        makeTarget({
          id: "t2",
          ownerId: "owner_ra",
          url: "https://ra.co/events/us/chicago",
        }),
        makeTarget({
          id: "t3",
          ownerId: "owner_ra",
          url: "https://ra.co/clubs/smartbar/events",
        }),
      ],
    });

    await renderSources();

    const smartbarSection = screen.getByRole("region", { name: "smartbar source owner" });
    expect(within(smartbarSection).getByText("Venue / 1 target")).toBeInTheDocument();
    expect(
      within(smartbarSection).getByRole("listitem", {
        name: "https://smartbarchicago.com/calendar source target",
      }),
    ).toBeInTheDocument();

    const raSection = screen.getByRole("region", { name: "Resident Advisor source owner" });
    expect(within(raSection).getByText("Listing platform / 2 targets")).toBeInTheDocument();
    expect(
      within(raSection).getByRole("listitem", {
        name: "https://ra.co/events/us/chicago source target",
      }),
    ).toBeInTheDocument();
    expect(
      within(raSection).getByRole("listitem", {
        name: "https://ra.co/clubs/smartbar/events source target",
      }),
    ).toBeInTheDocument();

    const bottleSection = screen.getByRole("region", { name: "Empty Bottle source owner" });
    expect(within(bottleSection).getByText("Promoter / 0 targets")).toBeInTheDocument();
    expect(
      within(bottleSection).getByText(/no source targets for this owner yet/i),
    ).toBeInTheDocument();
  });

  it("shows a clear empty message when there are no source owners", async () => {
    mockDirectoryApi({ owners: [], targets: [] });
    await renderSources();

    expect(
      screen.getByText(/no source owners yet\. create an owner to group its targets\./i),
    ).toBeInTheDocument();
  });
});

describe("Target URL links and plain-text fallback", () => {
  it("renders valid HTTP/HTTPS target URLs as safe external links with the full URL on inspection, and non-HTTP values as plain text", async () => {
    const owner = makeOwner("owner_smartbar", "smartbar", "venue");
    mockDirectoryApi({
      owners: [owner],
      targets: [
        makeTarget({
          id: "t_https",
          ownerId: "owner_smartbar",
          url: "https://www.smartbarchicago.com/calendar/",
        }),
        makeTarget({
          id: "t_http",
          ownerId: "owner_smartbar",
          url: "http://feeds.example.com:8080/chicago?page=2",
        }),
        makeTarget({
          id: "t_non_http",
          ownerId: "owner_smartbar",
          url: "dev-static://fixtures/chicago",
        }),
        makeTarget({
          id: "t_js",
          ownerId: "owner_smartbar",
          url: "javascript:alert(1)",
        }),
      ],
    });

    await renderSources();

    const httpsRow = screen.getByRole("listitem", {
      name: "https://www.smartbarchicago.com/calendar/ source target",
    });
    const httpsLink = within(httpsRow).getByRole("link", {
      name: "smartbarchicago.com/calendar",
    });
    expect(httpsLink).toHaveAttribute("href", "https://www.smartbarchicago.com/calendar/");
    expect(httpsLink).toHaveAttribute("target", "_blank");
    expect(httpsLink).toHaveAttribute("rel", expect.stringContaining("noopener"));
    expect(httpsLink).toHaveAttribute("rel", expect.stringContaining("noreferrer"));
    expect(httpsLink).toHaveAttribute("title", "https://www.smartbarchicago.com/calendar/");

    const httpRow = screen.getByRole("listitem", {
      name: "http://feeds.example.com:8080/chicago?page=2 source target",
    });
    const httpLink = within(httpRow).getByRole("link", {
      name: "feeds.example.com:8080/chicago?page=2",
    });
    expect(httpLink).toHaveAttribute(
      "href",
      "http://feeds.example.com:8080/chicago?page=2",
    );
    expect(httpLink).toHaveAttribute("target", "_blank");

    const nonHttpRow = screen.getByRole("listitem", {
      name: "dev-static://fixtures/chicago source target",
    });
    expect(within(nonHttpRow).queryByRole("link")).not.toBeInTheDocument();
    expect(
      within(nonHttpRow).getAllByText("dev-static://fixtures/chicago")[0],
    ).toBeInTheDocument();

    const jsRow = screen.getByRole("listitem", {
      name: "javascript:alert(1) source target",
    });
    expect(within(jsRow).queryByRole("link")).not.toBeInTheDocument();
    expect(
      within(jsRow).getAllByText("javascript:alert(1)")[0],
    ).toBeInTheDocument();
  });
});

describe("Target spec-sheet readout", () => {
  it("shows parser strategy, trust level, cadence, health, enabled state, and failure/rejection/duplicate counts with labels", async () => {
    const owner = makeOwner("owner_ra", "Resident Advisor", "listing-platform");
    mockDirectoryApi({
      owners: [owner],
      targets: [
        makeTarget({
          id: "t_spec",
          ownerId: "owner_ra",
          url: "https://ra.co/events/us/chicago",
          parserStrategy: "rss-event-feed",
          trustLevel: "supporting",
          refreshCadence: "manual",
          healthStatus: "degraded",
          enabled: false,
          failureCount: 3,
          rejectionCount: 7,
          duplicateCount: 11,
        }),
      ],
    });

    await renderSources();

    const row = screen.getByRole("listitem", {
      name: "https://ra.co/events/us/chicago source target",
    });

    const expectedSpecs = [
      ["Parser", "RSS event feed"],
      ["Trust", "Supporting"],
      ["Cadence", "Manual"],
      ["Health", "Degraded"],
      ["State", "Disabled"],
      ["Failures", "3"],
      ["Rejections", "7"],
      ["Duplicates", "11"],
    ] as const;

    for (const [label, value] of expectedSpecs) {
      expect(
        within(row).getByRole("definition", { name: label }),
      ).toHaveTextContent(value);
    }
  });

  it("shows a custom refresh cadence as saved", async () => {
    const owner = makeOwner("owner_smartbar", "smartbar", "venue");
    mockDirectoryApi({
      owners: [owner],
      targets: [
        makeTarget({
          id: "t_custom",
          ownerId: "owner_smartbar",
          refreshCadence: "weekly",
          enabled: true,
        }),
      ],
    });

    await renderSources();

    const row = screen.getByRole("listitem", {
      name: "https://smartbarchicago.com/calendar source target",
    });
    expect(
      within(row).getByRole("definition", { name: "Cadence" }),
    ).toHaveTextContent("weekly");
    expect(
      within(row).getByRole("definition", { name: "State" }),
    ).toHaveTextContent("Enabled");
  });
});

describe("Enable and Disable target actions", () => {
  it("names the target on its Enable/Disable button, shows a pending state while running, and sends one request while leaving other targets clickable", async () => {
    const user = userEvent.setup({ delay: null });
    const owner = makeOwner("owner_smartbar", "smartbar", "venue");
    const firstUrl = "https://smartbarchicago.com/calendar";
    const secondUrl = "https://ra.co/clubs/smartbar/events";
    const api = mockDirectoryApi(
      {
        owners: [owner],
        targets: [
          makeTarget({
            id: "t1",
            ownerId: "owner_smartbar",
            url: firstUrl,
            enabled: true,
          }),
          makeTarget({
            id: "t2",
            ownerId: "owner_smartbar",
            url: secondUrl,
            enabled: false,
          }),
        ],
      },
      { holdPatch: true },
    );

    await renderSources();

    const firstRow = screen.getByRole("listitem", {
      name: `${firstUrl} source target`,
    });
    const secondRow = screen.getByRole("listitem", {
      name: `${secondUrl} source target`,
    });

    const disableButton = within(firstRow).getByRole("button", {
      name: `Disable ${firstUrl}`,
    });
    const enableButton = within(secondRow).getByRole("button", {
      name: `Enable ${secondUrl}`,
    });

    await user.click(disableButton);

    const pendingButton = within(firstRow).getByRole("button", {
      name: `Disabling… ${firstUrl}`,
    });
    expect(pendingButton).toBeDisabled();
    expect(enableButton).toBeEnabled();

    await user.click(pendingButton);
    expect(patchCalls()).toHaveLength(1);

    api.release.current();

    await waitFor(() =>
      expect(statusRegion()).toHaveTextContent(/^source target disabled$/i),
    );
  });

  it("updates the target state and masthead enabled count on disable and re-enable", async () => {
    const user = userEvent.setup({ delay: null });
    const owner = makeOwner("owner_smartbar", "smartbar", "venue");
    const targetUrl = "https://smartbarchicago.com/calendar";
    mockDirectoryApi({
      owners: [owner],
      targets: [
        makeTarget({
          id: "t1",
          ownerId: "owner_smartbar",
          url: targetUrl,
          enabled: true,
        }),
      ],
    });

    await renderSources();
    expect(
      await screen.findByRole("listitem", { name: "Enabled sources: 1" }),
    ).toBeInTheDocument();

    const row = screen.getByRole("listitem", { name: `${targetUrl} source target` });
    await user.click(within(row).getByRole("button", { name: `Disable ${targetUrl}` }));

    await waitFor(() =>
      expect(statusRegion()).toHaveTextContent(/^source target disabled$/i),
    );
    expect(
      screen.getByRole("listitem", { name: "Enabled sources: 0" }),
    ).toBeInTheDocument();
    expect(
      within(row).getByRole("definition", { name: "State" }),
    ).toHaveTextContent("Disabled");

    const enableButton = within(row).getByRole("button", {
      name: `Enable ${targetUrl}`,
    });
    await user.click(enableButton);

    await waitFor(() =>
      expect(statusRegion()).toHaveTextContent(/^source target enabled$/i),
    );
    expect(
      screen.getByRole("listitem", { name: "Enabled sources: 1" }),
    ).toBeInTheDocument();
    expect(
      within(row).getByRole("definition", { name: "State" }),
    ).toHaveTextContent("Enabled");
    expect(patchCalls()).toEqual([
      { entity: "sourceTarget", id: "t1", input: { enabled: false } },
      { entity: "sourceTarget", id: "t1", input: { enabled: true } },
    ]);
  });

  it("keeps the previous state and alerts when toggling fails", async () => {
    const user = userEvent.setup({ delay: null });
    const owner = makeOwner("owner_smartbar", "smartbar", "venue");
    const targetUrl = "https://smartbarchicago.com/calendar";
    mockDirectoryApi(
      {
        owners: [owner],
        targets: [
          makeTarget({
            id: "t1",
            ownerId: "owner_smartbar",
            url: targetUrl,
            enabled: true,
          }),
        ],
      },
      { failPatch: true },
    );

    await renderSources();
    expect(
      await screen.findByRole("listitem", { name: "Enabled sources: 1" }),
    ).toBeInTheDocument();

    const row = screen.getByRole("listitem", { name: `${targetUrl} source target` });
    await user.click(within(row).getByRole("button", { name: `Disable ${targetUrl}` }));

    await waitFor(() =>
      expect(errorRegion()).toHaveTextContent("Source target toggle refused"),
    );
    expect(
      screen.getByRole("listitem", { name: "Enabled sources: 1" }),
    ).toBeInTheDocument();
    expect(
      within(row).getByRole("definition", { name: "State" }),
    ).toHaveTextContent("Enabled");
    const retryButton = within(row).getByRole("button", {
      name: `Disable ${targetUrl}`,
    });
    expect(retryButton).toBeEnabled();
    await waitFor(() => expect(retryButton).toHaveFocus());
  });

  it("reports that the toggle was saved and flips the button when reloading fails afterwards", async () => {
    const user = userEvent.setup({ delay: null });
    const owner = makeOwner("owner_smartbar", "smartbar", "venue");
    const targetUrl = "https://smartbarchicago.com/calendar";
    mockDirectoryApi(
      {
        owners: [owner],
        targets: [
          makeTarget({
            id: "t1",
            ownerId: "owner_smartbar",
            url: targetUrl,
            enabled: true,
          }),
        ],
      },
      { failReloadAfterPatch: true },
    );

    await renderSources();

    const row = screen.getByRole("listitem", { name: `${targetUrl} source target` });
    await user.click(within(row).getByRole("button", { name: `Disable ${targetUrl}` }));

    await waitFor(() =>
      expect(errorRegion()).toHaveTextContent(
        /source target disabled, but the list could not be reloaded/i,
      ),
    );
    expect(
      screen.getByRole("listitem", { name: "Enabled sources: 0" }),
    ).toBeInTheDocument();
    expect(
      within(row).getByRole("definition", { name: "State" }),
    ).toHaveTextContent("Disabled");
    expect(
      within(row).queryByRole("button", { name: `Disable ${targetUrl}` }),
    ).not.toBeInTheDocument();
    expect(
      within(row).getByRole("button", { name: `Enable ${targetUrl}` }),
    ).toBeEnabled();
    expect(patchCalls()).toHaveLength(1);
  });
});

describe("Operational health warnings", () => {
  it("shows health warnings as regular text without live regions", async () => {
    const owner = makeOwner("owner_smartbar", "smartbar", "venue");
    const targetUrl = "https://smartbarchicago.com/calendar";
    mockDirectoryApi({
      owners: [owner],
      targets: [
        makeTarget({
          id: "t1",
          ownerId: "owner_smartbar",
          url: targetUrl,
          healthStatus: "failing",
        }),
      ],
      healthByTarget: {
        t1: {
          status: "failing",
          consecutiveFailures: 4,
          consecutiveSuccesses: 0,
          warning: "1 consecutive source failure",
        },
      },
    });

    await renderSources();

    const row = screen.getByRole("listitem", { name: `${targetUrl} source target` });
    expect(within(row).getByText("Health warning")).toBeInTheDocument();
    expect(within(row).getByText("1 consecutive source failure")).toBeInTheDocument();
    expect(within(row).queryByRole("status")).not.toBeInTheDocument();
    expect(within(row).queryByRole("alert")).not.toBeInTheDocument();
    expect(screen.getAllByRole("status")).toHaveLength(1);
    expect(screen.getAllByRole("alert")).toHaveLength(1);
    expect(document.querySelectorAll("[aria-live]")).toHaveLength(0);
  });
});

describe("Sources section landmarks and index markers", () => {
  it("points every section label at a real heading and renders unique ordered index markers", async () => {
    const owner = makeOwner("owner_smartbar", "smartbar", "venue");
    mockDirectoryApi({
      owners: [owner],
      targets: [makeTarget({ id: "t1", ownerId: "owner_smartbar" })],
    });

    await renderSources();

    const headingsById = new Map(
      screen
        .getAllByRole("heading")
        .filter((heading) => heading.id)
        .map((heading) => [heading.id, heading]),
    );
    const labelledSections = Array.from(
      document.querySelectorAll("section[aria-labelledby]"),
    );
    expect(labelledSections.length).toBeGreaterThanOrEqual(3);
    for (const section of labelledSections) {
      const headingId = section.getAttribute("aria-labelledby");
      expect(headingId).toBeTruthy();
      expect(headingId ? headingsById.has(headingId) : false).toBe(true);
    }

    expect(
      screen.getAllByText(/^Sources \//).map((marker) => marker.textContent),
    ).toEqual(["Sources / 01", "Sources / 02"]);
  });
});
