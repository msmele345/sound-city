import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import { navigationStub } from "@/test/navigation-stub";

import { AdminShell } from "../admin-shell";
import { AdminSourceTargets } from "./admin-source-targets";

const fetchMock = vi.fn();

type Target = ReturnType<typeof makeTarget>;
type Owner = ReturnType<typeof makeOwner>;
type Sources = { owners: Owner[]; targets: Target[]; healthByTarget: object };

function makeOwner(id: string, name: string) {
  return {
    id,
    cityId: "city_chicago",
    name,
    slug: name.toLowerCase().replace(/\s+/g, "-"),
    kind: "venue",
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

const smartbar = makeOwner("source_owner_smartbar", "smartbar");
const emptyBottle = makeOwner("source_owner_empty_bottle", "Empty Bottle");
const targetUrl = "https://smartbarchicago.com/calendar";

function reply(body: unknown, status = 200) {
  return Promise.resolve({
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  });
}

function sourcesApi(
  initial: Partial<Sources> = {},
  options: { failSave?: boolean; failLoadsAfterSave?: boolean; hold?: boolean } = {},
) {
  let sources: Sources = {
    owners: [smartbar, emptyBottle],
    targets: [makeTarget()],
    healthByTarget: {},
    ...initial,
  };
  let saved = false;
  const release: { current: () => void } = { current: () => {} };
  const handler = (url: string, init?: RequestInit) => {
    if (url.startsWith("/api/admin/refresh-runs")) {
      return reply({ runs: [], logsByRun: {}, outcomesByRun: {}, reviewItems: [] });
    }
    if (init?.method === "POST" || init?.method === "PATCH") {
      if (options.failSave) return reply({ error: "Source write refused" }, 400);
      const { entity, id, input } = JSON.parse(String(init.body)) as {
        entity: string;
        id?: string;
        input: Record<string, unknown>;
      };
      const commit = () => {
        if (entity === "sourceOwner") {
          sources = {
            ...sources,
            owners: [...sources.owners, { ...makeOwner("source_owner_new", String(input.name)), ...input }],
          };
        } else if (init.method === "POST") {
          sources = {
            ...sources,
            targets: [...sources.targets, makeTarget({ id: "source_target_new", ...input })],
          };
        } else {
          sources = {
            ...sources,
            targets: sources.targets.map((target) =>
              target.id === id ? { ...target, ...input } : target,
            ),
          };
        }
        saved = true;
        return reply({ ok: true });
      };
      if (options.hold) {
        return new Promise((resolve) => {
          release.current = () => resolve(commit());
        });
      }
      return commit();
    }
    if (saved && options.failLoadsAfterSave) {
      return reply({ error: "Source targets unavailable" }, 500);
    }
    return reply(sources);
  };
  return Object.assign(handler, { release });
}

function writes() {
  return fetchMock.mock.calls
    .filter(([, init]) => {
      const method = (init as RequestInit | undefined)?.method;
      return method === "POST" || method === "PATCH";
    })
    .map(([, init]) => {
      const { method, body } = init as RequestInit;
      return { method, ...JSON.parse(String(body)) } as {
        method: string;
        entity: string;
        id?: string;
        input: Record<string, unknown>;
      };
    });
}

const statusRegion = () => screen.getByRole("status", { name: /admin status/i });
const errorRegion = () => screen.getByRole("alert", { name: /admin error/i });

type User = ReturnType<typeof userEvent.setup>;

async function renderSources(allowDevParser = false) {
  navigationStub.pathname = "/admin/sources";
  render(
    <AdminShell>
      <AdminSourceTargets allowDevParser={allowDevParser} />
    </AdminShell>,
  );
  await screen.findByRole("heading", { name: /^targets by owner$/i });
}

async function openCreateTarget(user: User) {
  await user.click(screen.getByRole("button", { name: "New source target" }));
  return within(screen.getByRole("form", { name: "Create source target" }));
}

async function openEdit(user: User, url = targetUrl) {
  const row = screen.getByRole("listitem", { name: `${url} source target` });
  await user.click(within(row).getByRole("button", { name: `Edit ${url}` }));
  return within(screen.getByRole("form", { name: `Edit ${url}` }));
}

const optionValues = (select: HTMLElement) =>
  within(select)
    .getAllByRole("option")
    .map((option) => (option as HTMLOptionElement).value);

const radioNames = (group: HTMLElement) =>
  within(group)
    .getAllByRole("radio")
    .map((radio) => (radio as HTMLInputElement).labels?.[0]?.textContent);

beforeEach(() => {
  fetchMock.mockReset();
  global.fetch = fetchMock;
  window.sessionStorage.clear();
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("source owner and target disclosures", () => {
  it("starts with both create forms closed and the owner directory in view", async () => {
    fetchMock.mockImplementation(sourcesApi());
    await renderSources();

    for (const name of ["New source owner", "New source target"]) {
      expect(screen.getByRole("button", { name })).toHaveAttribute(
        "aria-expanded",
        "false",
      );
    }
    expect(screen.queryByRole("form", { name: "Create source owner" })).not.toBeInTheDocument();
    expect(screen.queryByRole("form", { name: "Create source target" })).not.toBeInTheDocument();
    expect(
      screen.getByRole("region", { name: "smartbar source owner" }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("form", { name: `Edit ${targetUrl}` }),
    ).not.toBeInTheDocument();
  });

  it("explains an owner is needed first, then offers the target form once one is created, with no reload", async () => {
    const user = userEvent.setup({ delay: null });
    fetchMock.mockImplementation(sourcesApi({ owners: [], targets: [] }));
    await renderSources();

    await user.click(screen.getByRole("button", { name: "New source target" }));
    expect(screen.getByText(/create a source owner first/i)).toBeVisible();
    expect(
      screen.queryByRole("form", { name: "Create source target" }),
    ).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "New source owner" }));
    const ownerForm = within(screen.getByRole("form", { name: "Create source owner" }));
    await user.type(ownerForm.getByLabelText("Owner name"), "Hideout");
    await user.click(ownerForm.getByRole("button", { name: "Create" }));

    await waitFor(() =>
      expect(statusRegion()).toHaveTextContent(/^source owner saved$/i),
    );
    expect(writes()).toEqual([
      {
        method: "POST",
        entity: "sourceOwner",
        input: { cityId: "city_chicago", name: "Hideout", slug: "", kind: "venue", notes: "" },
      },
    ]);

    const targetForm = within(screen.getByRole("form", { name: "Create source target" }));
    expect(
      (targetForm.getByLabelText("Owner") as HTMLSelectElement).selectedOptions[0],
    ).toHaveTextContent("Hideout");
  });
});

describe("create source target", () => {
  it("sends the same payload as before, with daily cadence, healthy status and enabled on", async () => {
    const user = userEvent.setup({ delay: null });
    fetchMock.mockImplementation(sourcesApi());
    await renderSources();

    const form = await openCreateTarget(user);
    expect(form.getByRole("checkbox", { name: "Enabled" })).toBeChecked();
    expect(form.getByRole("radio", { name: "Daily" })).toBeChecked();
    await user.type(form.getByLabelText("Target URL"), "https://example.com/events");
    await user.click(form.getByRole("button", { name: "Create" }));

    await waitFor(() =>
      expect(statusRegion()).toHaveTextContent(/^source target saved$/i),
    );
    expect(writes()).toEqual([
      {
        method: "POST",
        entity: "sourceTarget",
        input: {
          cityId: "city_chicago",
          ownerId: "source_owner_smartbar",
          url: "https://example.com/events",
          sourceType: "official-venue-calendar",
          parserStrategy: "venue-calendar",
          trustLevel: "primary",
          enabled: true,
          confidenceAdjustment: 0,
          healthStatus: "healthy",
          refreshCadence: "daily",
          notes: "",
        },
      },
    ]);
  });

  it("sends enabled false when the Enabled chip is switched off", async () => {
    const user = userEvent.setup({ delay: null });
    fetchMock.mockImplementation(sourcesApi());
    await renderSources();

    const form = await openCreateTarget(user);
    await user.type(form.getByLabelText("Target URL"), "https://example.com/events");
    await user.click(form.getByRole("checkbox", { name: "Enabled" }));
    expect(form.getByRole("checkbox", { name: "Enabled" })).not.toBeChecked();
    await user.click(form.getByRole("button", { name: "Create" }));

    await waitFor(() => expect(writes()).toHaveLength(1));
    expect(writes()[0].input.enabled).toBe(false);
  });

  it("shows readable labels and sends the raw values", async () => {
    const user = userEvent.setup({ delay: null });
    fetchMock.mockImplementation(sourcesApi());
    await renderSources();

    const form = await openCreateTarget(user);
    expect(
      within(form.getByLabelText("Owner")).getAllByRole("option").map((o) => o.textContent),
    ).toEqual(["smartbar", "Empty Bottle"]);
    expect(
      within(form.getByLabelText("Source type")).getAllByRole("option").map((o) => o.textContent),
    ).toContain("Official venue calendar");
    expect(
      within(form.getByLabelText("Parser strategy")).getAllByRole("option").map((o) => o.textContent),
    ).toContain("RSS event feed");
    expect(radioNames(form.getByRole("radiogroup", { name: "Trust level" }))).toEqual([
      "Primary",
      "Supporting",
      "Experimental",
    ]);
    expect(radioNames(form.getByRole("radiogroup", { name: "Refresh cadence" }))).toEqual([
      "Manual",
      "Daily",
    ]);

    await user.selectOptions(form.getByLabelText("Owner"), "Empty Bottle");
    await user.type(form.getByLabelText("Target URL"), "https://example.com/events");
    await user.selectOptions(form.getByLabelText("Source type"), "Resident Advisor");
    await user.selectOptions(form.getByLabelText("Parser strategy"), "RSS event feed");
    await user.click(form.getByRole("radio", { name: "Experimental" }));
    await user.click(form.getByRole("radio", { name: "Manual" }));
    await user.click(form.getByRole("button", { name: "Create" }));

    await waitFor(() => expect(writes()).toHaveLength(1));
    expect(writes()[0].input).toMatchObject({
      ownerId: "source_owner_empty_bottle",
      sourceType: "resident-advisor",
      parserStrategy: "rss-event-feed",
      trustLevel: "experimental",
      refreshCadence: "manual",
    });
  });

  it("hides the dev-static parser when it is not allowed", async () => {
    const user = userEvent.setup({ delay: null });
    fetchMock.mockImplementation(sourcesApi());
    await renderSources(false);
    const form = await openCreateTarget(user);
    expect(optionValues(form.getByLabelText("Parser strategy"))).toEqual([
      "venue-calendar",
      "rss-event-feed",
      "artist-social",
      "resident-advisor",
    ]);
  });

  it("offers the dev-static parser, with a readable label, when allowed", async () => {
    const user = userEvent.setup({ delay: null });
    fetchMock.mockImplementation(sourcesApi());
    await renderSources(true);
    const form = await openCreateTarget(user);
    expect(optionValues(form.getByLabelText("Parser strategy"))).toContain("dev-static");
    expect(
      form.getByRole("option", { name: "Dev static" }),
    ).toBeInTheDocument();
  });
});

describe("edit source target", () => {
  it("fills the form with the target's current values, including health status", async () => {
    const user = userEvent.setup({ delay: null });
    fetchMock.mockImplementation(
      sourcesApi({
        targets: [
          makeTarget({
            sourceType: "ticketing",
            parserStrategy: "artist-social",
            trustLevel: "experimental",
            healthStatus: "degraded",
            refreshCadence: "manual",
            confidenceAdjustment: 3,
            notes: "Check weekly",
          }),
        ],
      }),
    );
    await renderSources();

    const form = await openEdit(user);
    expect(form.getByLabelText("Target URL")).toHaveValue(targetUrl);
    expect(form.getByLabelText("Source type")).toHaveValue("ticketing");
    expect(form.getByLabelText("Parser strategy")).toHaveValue("artist-social");
    expect(form.getByRole("radio", { name: "Experimental" })).toBeChecked();
    expect(form.getByRole("radio", { name: "Degraded" })).toBeChecked();
    expect(radioNames(form.getByRole("radiogroup", { name: "Health status" }))).toEqual([
      "Healthy",
      "Degraded",
      "Failing",
      "Disabled",
    ]);
    expect(form.getByRole("radio", { name: "Manual" })).toBeChecked();
    expect(form.getByLabelText("Confidence adjustment")).toHaveValue(3);
    expect(form.getByLabelText("Notes")).toHaveValue("Check weekly");
    expect(form.queryByRole("checkbox", { name: "Enabled" })).not.toBeInTheDocument();
  });

  it("keeps an existing dev-static parser selectable and saved when the parser is gated off", async () => {
    const user = userEvent.setup({ delay: null });
    fetchMock.mockImplementation(
      sourcesApi({ targets: [makeTarget({ parserStrategy: "dev-static" })] }),
    );
    await renderSources(false);

    const createForm = await openCreateTarget(user);
    expect(optionValues(createForm.getByLabelText("Parser strategy"))).not.toContain(
      "dev-static",
    );

    const form = await openEdit(user);
    const parser = form.getByLabelText("Parser strategy") as HTMLSelectElement;
    expect(optionValues(parser)).toContain("dev-static");
    expect(parser.value).toBe("dev-static");

    await user.click(form.getByRole("button", { name: "Save changes" }));
    await waitFor(() => expect(writes()).toHaveLength(1));
    expect(writes()[0]).toMatchObject({
      method: "PATCH",
      id: "source_target_smartbar_calendar",
      input: { parserStrategy: "dev-static" },
    });
  });

  it("shows a custom cadence as an extra selected option and keeps it unless changed", async () => {
    const user = userEvent.setup({ delay: null });
    fetchMock.mockImplementation(
      sourcesApi({ targets: [makeTarget({ refreshCadence: "weekly" })] }),
    );
    await renderSources();

    const form = await openEdit(user);
    expect(radioNames(form.getByRole("radiogroup", { name: "Refresh cadence" }))).toEqual([
      "Manual",
      "Daily",
      "weekly",
    ]);
    expect(form.getByRole("radio", { name: "weekly" })).toBeChecked();

    await user.click(form.getByRole("button", { name: "Save changes" }));
    await waitFor(() => expect(writes()).toHaveLength(1));
    expect(writes()[0].input).toEqual({
      url: targetUrl,
      sourceType: "official-venue-calendar",
      parserStrategy: "venue-calendar",
      trustLevel: "primary",
      healthStatus: "healthy",
      confidenceAdjustment: 0,
      refreshCadence: "weekly",
      notes: "",
    });

    await waitFor(() =>
      expect(screen.getByRole("button", { name: `Edit ${targetUrl}` })).toHaveFocus(),
    );
    const again = await openEdit(user);
    await user.click(again.getByRole("radio", { name: "Daily" }));
    await user.click(again.getByRole("button", { name: "Save changes" }));
    await waitFor(() => expect(writes()).toHaveLength(2));
    expect(writes()[1].input.refreshCadence).toBe("daily");
  });
});

describe("saving source forms", () => {
  it("disables the submit button while saving and sends one request", async () => {
    const user = userEvent.setup({ delay: null });
    const api = sourcesApi({}, { hold: true });
    fetchMock.mockImplementation(api);
    await renderSources();

    const form = await openEdit(user);
    await user.click(form.getByRole("button", { name: "Save changes" }));
    const pending = form.getByRole("button", { name: "Saving…" });
    expect(pending).toBeDisabled();
    await user.click(pending);
    expect(writes()).toHaveLength(1);

    api.release.current();
    await waitFor(() =>
      expect(statusRegion()).toHaveTextContent(/^source target saved$/i),
    );
  });

  it("resets and closes a saved create form, refocuses its button and announces", async () => {
    const user = userEvent.setup({ delay: null });
    fetchMock.mockImplementation(sourcesApi());
    await renderSources();

    const form = await openCreateTarget(user);
    await user.type(form.getByLabelText("Target URL"), "https://example.com/events");
    await user.click(form.getByRole("radio", { name: "Manual" }));
    await user.click(form.getByRole("button", { name: "Create" }));

    await waitFor(() =>
      expect(statusRegion()).toHaveTextContent(/^source target saved$/i),
    );
    const toggle = screen.getByRole("button", { name: "New source target" });
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    expect(toggle).toHaveFocus();
    expect(
      screen.queryByRole("form", { name: "Create source target" }),
    ).not.toBeInTheDocument();

    const again = await openCreateTarget(user);
    expect(again.getByLabelText("Target URL")).toHaveValue("");
    expect(again.getByRole("radio", { name: "Daily" })).toBeChecked();
  });

  it("closes a saved edit and refocuses the Edit button", async () => {
    const user = userEvent.setup({ delay: null });
    fetchMock.mockImplementation(sourcesApi());
    await renderSources();

    const form = await openEdit(user);
    await user.type(form.getByLabelText("Notes"), "Moved");
    await user.click(form.getByRole("button", { name: "Save changes" }));

    await waitFor(() =>
      expect(statusRegion()).toHaveTextContent(/^source target saved$/i),
    );
    const toggle = screen.getByRole("button", { name: `Edit ${targetUrl}` });
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    await waitFor(() => expect(toggle).toHaveFocus());
    expect(screen.queryByRole("form", { name: `Edit ${targetUrl}` })).not.toBeInTheDocument();
  });

  it("keeps the form open with its inputs and alerts when a save fails", async () => {
    const user = userEvent.setup({ delay: null });
    fetchMock.mockImplementation(sourcesApi({}, { failSave: true }));
    await renderSources();

    const form = await openCreateTarget(user);
    await user.type(form.getByLabelText("Target URL"), "https://example.com/events");
    await user.click(form.getByRole("radio", { name: "Experimental" }));
    await user.click(form.getByRole("button", { name: "Create" }));

    await waitFor(() =>
      expect(errorRegion()).toHaveTextContent("Source write refused"),
    );
    expect(screen.getByRole("button", { name: "New source target" })).toHaveAttribute(
      "aria-expanded",
      "true",
    );
    expect(form.getByLabelText("Target URL")).toHaveValue("https://example.com/events");
    expect(form.getByRole("radio", { name: "Experimental" })).toBeChecked();
    await waitFor(() => expect(form.getByRole("button", { name: "Create" })).toBeEnabled());
  });

  it("says the target was saved when only reloading the list fails", async () => {
    const user = userEvent.setup({ delay: null });
    fetchMock.mockImplementation(sourcesApi({}, { failLoadsAfterSave: true }));
    await renderSources();

    const form = await openEdit(user);
    await user.click(form.getByRole("button", { name: "Save changes" }));

    await waitFor(() =>
      expect(errorRegion()).toHaveTextContent(
        /source target saved, but the list could not be reloaded/i,
      ),
    );
    expect(writes()).toHaveLength(1);
  });
});

describe("several open forms", () => {
  it("work independently and keep every document id unique", async () => {
    const user = userEvent.setup({ delay: null });
    fetchMock.mockImplementation(
      sourcesApi({
        targets: [
          makeTarget(),
          makeTarget({
            id: "source_target_bottle",
            ownerId: "source_owner_empty_bottle",
            url: "https://emptybottle.com/calendar",
          }),
        ],
      }),
    );
    await renderSources();

    const create = await openCreateTarget(user);
    const first = await openEdit(user);
    const second = await openEdit(user, "https://emptybottle.com/calendar");
    await user.click(await screen.findByRole("button", { name: "New source owner" }));

    await user.click(create.getByRole("radio", { name: "Experimental" }));
    await user.click(first.getByRole("radio", { name: "Supporting" }));
    await user.click(second.getByRole("radio", { name: "Manual" }));

    expect(create.getByRole("radio", { name: "Experimental" })).toBeChecked();
    expect(create.getByRole("radio", { name: "Daily" })).toBeChecked();
    expect(first.getByRole("radio", { name: "Supporting" })).toBeChecked();
    expect(first.getByRole("radio", { name: "Daily" })).toBeChecked();
    expect(second.getByRole("radio", { name: "Manual" })).toBeChecked();
    expect(second.getByRole("radio", { name: "Primary" })).toBeChecked();

    const ids = Array.from(document.querySelectorAll("[id]"), (node) => node.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
});
