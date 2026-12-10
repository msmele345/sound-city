import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import { navigationStub } from "@/test/navigation-stub";

import { AdminShell } from "../admin-shell";
import { AdminSourceTargets } from "./admin-source-targets";

const fetchMock = vi.fn();

function owner(id: string, name: string) {
  return {
    id,
    cityId: "city_chicago",
    name,
    slug: name.toLowerCase().replace(/\s+/g, "-"),
    kind: "venue",
    notes: "",
  };
}

function makeSources() {
  return {
    owners: [
      owner("source_owner_smartbar", "smartbar"),
      owner("source_owner_empty_bottle", "Empty Bottle"),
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
}

function reply(body: unknown, status = 200) {
  return Promise.resolve({
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  });
}

/**
 * A fake admin API for the Sources view. Owners and targets are forgotten
 * once deleted, and an owner with targets refuses deletion as the server does.
 */
function sourcesApi({ failReloadAfterDelete = false } = {}) {
  let sources = makeSources();
  let deleted = false;
  return (url: string, init?: RequestInit) => {
    if (url.startsWith("/api/admin/refresh-runs")) {
      return reply({ runs: [], logsByRun: {}, outcomesByRun: {}, reviewItems: [] });
    }
    if (init?.method === "DELETE") {
      const { entity, id } = JSON.parse(String(init.body)) as {
        entity: string;
        id: string;
      };
      if (
        entity === "sourceOwner" &&
        sources.targets.some((target) => target.ownerId === id)
      ) {
        return reply(
          { error: "Cannot delete a source owner that still has source targets" },
          400,
        );
      }
      sources = {
        ...sources,
        owners: sources.owners.filter((record) => record.id !== id),
        targets: sources.targets.filter((record) => record.id !== id),
      };
      deleted = true;
      return reply({ ok: true });
    }
    if (deleted && failReloadAfterDelete) {
      return reply({ error: "Source targets unavailable" }, 500);
    }
    return reply(sources);
  };
}

function deleteRequests() {
  return fetchMock.mock.calls
    .filter(([, init]) => (init as RequestInit | undefined)?.method === "DELETE")
    .map(([, init]) => JSON.parse(String((init as RequestInit).body)));
}

const statusRegion = () => screen.getByRole("status", { name: /admin status/i });
const errorRegion = () => screen.getByRole("alert", { name: /admin error/i });

const targetUrl = "https://smartbarchicago.com/calendar";

function renderSources() {
  navigationStub.pathname = "/admin/sources";
  return render(
    <AdminShell>
      <AdminSourceTargets />
    </AdminShell>,
  );
}

beforeEach(() => {
  fetchMock.mockReset();
  global.fetch = fetchMock;
  window.sessionStorage.clear();
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("AdminSourceTargets inline delete", () => {
  it("deletes a source target after confirming and focuses its owner's heading", async () => {
    const user = userEvent.setup({ delay: null });
    const confirmSpy = vi.spyOn(window, "confirm");
    fetchMock.mockImplementation(sourcesApi());
    renderSources();

    const row = await screen.findByRole("listitem", {
      name: `${targetUrl} source target`,
    });
    await user.click(within(row).getByRole("button", { name: `Delete ${targetUrl}` }));
    expect(deleteRequests()).toHaveLength(0);
    expect(
      within(row).getByRole("button", { name: `Confirm delete ${targetUrl}` }),
    ).toHaveAccessibleDescription(/cannot be undone/i);

    await user.click(
      within(row).getByRole("button", { name: `Confirm delete ${targetUrl}` }),
    );

    await waitFor(() =>
      expect(statusRegion()).toHaveTextContent(/^source target deleted$/i),
    );
    expect(deleteRequests()).toEqual([
      { entity: "sourceTarget", id: "source_target_smartbar_calendar" },
    ]);
    expect(
      screen.queryByRole("listitem", { name: `${targetUrl} source target` }),
    ).not.toBeInTheDocument();
    await waitFor(() =>
      expect(
        screen.getByRole("heading", { name: "smartbar source owner" }),
      ).toHaveFocus(),
    );
    expect(confirmSpy).not.toHaveBeenCalled();
  });

  it("keeps an owner that still has targets and alerts the server's reason", async () => {
    const user = userEvent.setup({ delay: null });
    fetchMock.mockImplementation(sourcesApi());
    renderSources();

    const ownerSection = await screen.findByRole("region", {
      name: "smartbar source owner",
    });
    await user.click(
      within(ownerSection).getByRole("button", {
        name: "Delete smartbar source owner",
      }),
    );
    const confirm = within(ownerSection).getByRole("button", {
      name: "Confirm delete smartbar source owner",
    });
    await user.click(confirm);

    await waitFor(() =>
      expect(errorRegion()).toHaveTextContent(
        "Cannot delete a source owner that still has source targets",
      ),
    );
    expect(
      screen.getByRole("region", { name: "smartbar source owner" }),
    ).toBeInTheDocument();
    await waitFor(() => expect(confirm).toHaveFocus());
    expect(confirm).toBeEnabled();
    expect(deleteRequests()).toEqual([
      { entity: "sourceOwner", id: "source_owner_smartbar" },
    ]);
  });

  it("deletes an owner with no targets and focuses the Targets by Owner heading", async () => {
    const user = userEvent.setup({ delay: null });
    fetchMock.mockImplementation(sourcesApi());
    renderSources();

    const ownerSection = await screen.findByRole("region", {
      name: "Empty Bottle source owner",
    });
    await user.click(
      within(ownerSection).getByRole("button", {
        name: "Delete Empty Bottle source owner",
      }),
    );
    await user.click(
      within(ownerSection).getByRole("button", {
        name: "Confirm delete Empty Bottle source owner",
      }),
    );

    await waitFor(() =>
      expect(statusRegion()).toHaveTextContent(/^source owner deleted$/i),
    );
    expect(
      screen.queryByRole("region", { name: "Empty Bottle source owner" }),
    ).not.toBeInTheDocument();
    await waitFor(() =>
      expect(
        screen.getByRole("heading", { name: /^targets by owner$/i }),
      ).toHaveFocus(),
    );
  });

  it("says the target was deleted when only reloading the list fails", async () => {
    const user = userEvent.setup({ delay: null });
    fetchMock.mockImplementation(sourcesApi({ failReloadAfterDelete: true }));
    renderSources();

    const row = await screen.findByRole("listitem", {
      name: `${targetUrl} source target`,
    });
    await user.click(within(row).getByRole("button", { name: `Delete ${targetUrl}` }));
    await user.click(
      within(row).getByRole("button", { name: `Confirm delete ${targetUrl}` }),
    );

    await waitFor(() =>
      expect(errorRegion()).toHaveTextContent(
        /source target deleted, but the list could not be reloaded/i,
      ),
    );
    expect(deleteRequests()).toHaveLength(1);
  });

  it("cancels a target delete with Cancel or Escape and shows a sent delete as pending", async () => {
    const user = userEvent.setup({ delay: null });
    const api = sourcesApi();
    let finish: () => void = () => {};
    fetchMock.mockImplementation((url: string, init?: RequestInit) =>
      init?.method === "DELETE"
        ? new Promise((resolve) => {
            finish = () => resolve(api(url, init));
          })
        : api(url, init),
    );
    renderSources();

    const row = await screen.findByRole("listitem", {
      name: `${targetUrl} source target`,
    });
    await user.click(within(row).getByRole("button", { name: `Delete ${targetUrl}` }));
    await user.click(
      within(row).getByRole("button", { name: `Cancel deleting ${targetUrl}` }),
    );
    expect(
      within(row).getByRole("button", { name: `Delete ${targetUrl}` }),
    ).toHaveFocus();

    await user.keyboard("{Enter}");
    await user.keyboard("{Escape}");
    expect(
      within(row).getByRole("button", { name: `Delete ${targetUrl}` }),
    ).toHaveFocus();
    expect(deleteRequests()).toHaveLength(0);

    await user.keyboard("{Enter}");
    await user.click(
      within(row).getByRole("button", { name: `Confirm delete ${targetUrl}` }),
    );
    const pending = within(row).getByRole("button", {
      name: `Deleting… ${targetUrl}`,
    });
    expect(pending).toBeDisabled();
    expect(
      within(row).getByRole("button", { name: `Cancel deleting ${targetUrl}` }),
    ).toBeDisabled();
    await user.click(pending);
    expect(deleteRequests()).toHaveLength(1);

    finish();
    await waitFor(() =>
      expect(statusRegion()).toHaveTextContent(/^source target deleted$/i),
    );
  });
});
