import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import { navigationStub } from "@/test/navigation-stub";

import { AdminShell } from "../admin-shell";
import { AdminCatalog } from "./admin-catalog";

// Event fixtures are dated in 2026; hold the clock before all of them so the
// catalog lists them under Upcoming, its default.
beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-01-01T18:00:00.000Z"));
});

afterEach(() => {
  vi.useRealTimers();
});

const fetchMock = vi.fn();

const provenance = {
  id: "source_smartbar",
  title: "smartbar venue page",
  url: "https://example.com/smartbar",
  lastVerifiedAt: "2026-05-15",
};

function makeSnapshot() {
  return {
    cities: [{ id: "city_chicago", name: "Chicago", slug: "chicago" }],
    venues: [
      {
        id: "venue_smartbar",
        citySlug: "chicago",
        name: "smartbar",
        slug: "smartbar",
        neighborhood: "Wrigleyville",
        address: "3730 N Clark St",
        capacity: 400,
        source: provenance,
        signals: [
          {
            id: "signal_smartbar_sound",
            venueSlug: "smartbar",
            category: "sound",
            value: "Basement room with house and techno-focused programming.",
            source: provenance,
          },
        ],
      },
      {
        id: "venue_hide_out",
        citySlug: "chicago",
        name: "The Hideout",
        slug: "the-hideout",
        neighborhood: "Goose Island",
        address: "1354 W Wabansia Ave",
        capacity: 150,
        source: provenance,
        signals: [],
      },
    ],
    artists: [
      {
        id: "artist_posthuman",
        citySlug: "chicago",
        name: "Posthuman",
        slug: "posthuman",
        bio: "Acid and techno artist.",
        styles: ["techno", "acid"],
        showcase: true,
        source: provenance,
        links: [
          {
            id: "link_posthuman_ra",
            artistSlug: "posthuman",
            kind: "resident-advisor",
            label: "Resident Advisor profile",
            url: "https://example.com/posthuman-ra",
            source: provenance,
          },
        ],
      },
    ],
    events: [
      {
        id: "event_family_matters",
        citySlug: "chicago",
        title: "Family Matters feat. Posthuman",
        slug: "family-matters-posthuman",
        startsAt: "2026-05-22T02:00:00.000Z",
        venue: {
          name: "smartbar",
          slug: "smartbar",
          neighborhood: "Wrigleyville",
        },
        artists: [{ name: "Posthuman", slug: "posthuman" }],
        styles: ["techno", "acid"],
        source: provenance,
      },
    ],
    sources: [provenance],
  };
}

type Snapshot = ReturnType<typeof makeSnapshot>;

function without(snapshot: Snapshot, id: string): Snapshot {
  return {
    ...snapshot,
    venues: snapshot.venues
      .filter((venue) => venue.id !== id)
      .map((venue) => ({
        ...venue,
        signals: venue.signals.filter((signal) => signal.id !== id),
      })),
    artists: snapshot.artists
      .filter((artist) => artist.id !== id)
      .map((artist) => ({
        ...artist,
        links: artist.links.filter((link) => link.id !== id),
      })),
    events: snapshot.events.filter((event) => event.id !== id),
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
 * A fake catalog API that forgets a record once it is deleted. `onDelete`
 * can answer a DELETE itself, e.g. to fail it or hold it open.
 */
function catalogApi({
  onDelete,
  failReloadAfterDelete = false,
}: {
  onDelete?: () => Promise<unknown>;
  failReloadAfterDelete?: boolean;
} = {}) {
  let snapshot = makeSnapshot();
  let deleted = false;
  return (_url: string, init?: RequestInit) => {
    if (init?.method === "DELETE") {
      const { id } = JSON.parse(String(init.body)) as { id: string };
      const answer = onDelete?.() ?? reply({ ok: true });
      return answer.then((response) => {
        if ((response as { ok: boolean }).ok) {
          snapshot = without(snapshot, id);
          deleted = true;
        }
        return response;
      });
    }
    if (deleted && failReloadAfterDelete) {
      return reply({ error: "Admin catalog unavailable" }, 500);
    }
    return reply(snapshot);
  };
}

function deleteRequests() {
  return fetchMock.mock.calls.filter(
    ([, init]) => (init as RequestInit | undefined)?.method === "DELETE",
  );
}

const statusRegion = () =>
  screen.getByRole("status", { name: /admin status/i });
const errorRegion = () => screen.getByRole("alert", { name: /admin error/i });

function renderCatalog() {
  navigationStub.pathname = "/admin";
  return render(
    <AdminShell>
      <AdminCatalog />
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

describe("AdminCatalog inline delete", () => {
  it("asks in place before deleting, warns it cannot be undone, and sends nothing yet", async () => {
    const user = userEvent.setup({ delay: null });
    const confirmSpy = vi.spyOn(window, "confirm");
    fetchMock.mockImplementation(catalogApi());
    renderCatalog();

    const row = await screen.findByRole("listitem", {
      name: /^smartbar venue record$/i,
    });
    await user.click(
      within(row).getByRole("button", { name: "Delete smartbar" }),
    );

    const confirm = within(row).getByRole("button", {
      name: "Confirm delete smartbar",
    });
    expect(confirm).toHaveAccessibleDescription(/cannot be undone/i);
    await waitFor(() =>
      expect(
        within(row).getByRole("button", { name: "Cancel deleting smartbar" }),
      ).toHaveFocus(),
    );
    expect(
      within(row).queryByRole("button", { name: "Delete smartbar" }),
    ).not.toBeInTheDocument();
    expect(confirmSpy).not.toHaveBeenCalled();
    expect(deleteRequests()).toHaveLength(0);
  });

  it("closes on Cancel or Escape, returns focus to Delete, and sends nothing", async () => {
    const user = userEvent.setup({ delay: null });
    fetchMock.mockImplementation(catalogApi());
    renderCatalog();

    const row = await screen.findByRole("listitem", {
      name: /posthuman artist record/i,
    });
    await user.click(
      within(row).getByRole("button", { name: "Delete Posthuman" }),
    );
    await user.click(
      within(row).getByRole("button", { name: "Cancel deleting Posthuman" }),
    );

    await waitFor(() =>
      expect(
        within(row).getByRole("button", { name: "Delete Posthuman" }),
      ).toHaveFocus(),
    );
    expect(
      within(row).queryByRole("button", { name: "Confirm delete Posthuman" }),
    ).not.toBeInTheDocument();

    // Keyboard only: open with Enter, close with Escape.
    await user.keyboard("{Enter}");
    await waitFor(() =>
      expect(
        within(row).getByRole("button", { name: "Cancel deleting Posthuman" }),
      ).toHaveFocus(),
    );
    await user.keyboard("{Escape}");

    await waitFor(() =>
      expect(
        within(row).getByRole("button", { name: "Delete Posthuman" }),
      ).toHaveFocus(),
    );
    expect(
      within(row).queryByRole("button", { name: "Confirm delete Posthuman" }),
    ).not.toBeInTheDocument();
    expect(deleteRequests()).toHaveLength(0);
  });

  it("shows the delete as pending and sends it only once", async () => {
    const user = userEvent.setup({ delay: null });
    let finish: (response: unknown) => void = () => {};
    fetchMock.mockImplementation(
      catalogApi({
        onDelete: () =>
          new Promise((resolve) => {
            finish = resolve;
          }),
      }),
    );
    renderCatalog();

    const row = await screen.findByRole("listitem", {
      name: /family matters feat\. posthuman/i,
    });
    await user.click(
      within(row).getByRole("button", {
        name: "Delete Family Matters feat. Posthuman",
      }),
    );
    const confirm = within(row).getByRole("button", {
      name: "Confirm delete Family Matters feat. Posthuman",
    });
    await user.click(confirm);

    const pending = within(row).getByRole("button", {
      name: "Deleting… Family Matters feat. Posthuman",
    });
    expect(pending).toBeDisabled();
    expect(
      within(row).getByRole("button", {
        name: "Cancel deleting Family Matters feat. Posthuman",
      }),
    ).toBeDisabled();
    await user.click(pending);
    await user.keyboard("{Escape}");
    expect(deleteRequests()).toHaveLength(1);
    expect(JSON.parse(String(deleteRequests()[0][1]?.body))).toEqual({
      entity: "event",
      id: "event_family_matters",
    });

    finish(await reply({ ok: true }));
    await waitFor(() =>
      expect(
        screen.queryByRole("listitem", {
          name: /family matters feat\. posthuman/i,
        }),
      ).not.toBeInTheDocument(),
    );
  });

  it("removes the row, announces it politely, and moves focus to the list heading", async () => {
    const user = userEvent.setup({ delay: null });
    fetchMock.mockImplementation(catalogApi());
    renderCatalog();

    const row = await screen.findByRole("listitem", {
      name: /resident advisor profile artist link record/i,
    });
    await user.click(
      within(row).getByRole("button", {
        name: "Delete Resident Advisor profile",
      }),
    );
    await user.click(
      within(row).getByRole("button", {
        name: "Confirm delete Resident Advisor profile",
      }),
    );

    await waitFor(() =>
      expect(statusRegion()).toHaveTextContent(/^artist link deleted$/i),
    );
    expect(errorRegion()).toBeEmptyDOMElement();
    expect(
      screen.queryByRole("listitem", {
        name: /resident advisor profile artist link record/i,
      }),
    ).not.toBeInTheDocument();
    await waitFor(() =>
      expect(
        screen.getByRole("heading", { name: /^artist links$/i }),
      ).toHaveFocus(),
    );
  });

  it("keeps the record and focus on a failed delete, and alerts the error", async () => {
    const user = userEvent.setup({ delay: null });
    fetchMock.mockImplementation(
      catalogApi({
        onDelete: () => reply({ error: "Venue signal is locked" }, 400),
      }),
    );
    renderCatalog();

    const row = await screen.findByRole("listitem", {
      name: /sound venue signal record/i,
    });
    await user.click(
      within(row).getByRole("button", { name: "Delete sound signal" }),
    );
    await user.click(
      within(row).getByRole("button", { name: "Confirm delete sound signal" }),
    );

    expect(
      await screen.findByText("Venue signal is locked"),
    ).toBeInTheDocument();
    expect(errorRegion()).toHaveTextContent("Venue signal is locked");
    expect(
      screen.getByRole("listitem", { name: /sound venue signal record/i }),
    ).toBeInTheDocument();
    await waitFor(() =>
      expect(
        within(row).getByRole("button", {
          name: "Confirm delete sound signal",
        }),
      ).toHaveFocus(),
    );
    expect(
      within(row).getByRole("button", { name: "Confirm delete sound signal" }),
    ).toBeEnabled();
    expect(deleteRequests()).toHaveLength(1);
  });

  it("says the record was deleted when only reloading the list fails", async () => {
    const user = userEvent.setup({ delay: null });
    fetchMock.mockImplementation(catalogApi({ failReloadAfterDelete: true }));
    renderCatalog();

    const row = await screen.findByRole("listitem", {
      name: /the hideout venue record/i,
    });
    await user.click(
      within(row).getByRole("button", { name: "Delete The Hideout" }),
    );
    await user.click(
      within(row).getByRole("button", { name: "Confirm delete The Hideout" }),
    );

    await waitFor(() =>
      expect(errorRegion()).toHaveTextContent(
        /venue deleted, but the list could not be reloaded/i,
      ),
    );
    expect(deleteRequests()).toHaveLength(1);
  });
});
