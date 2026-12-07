import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import {
  adminSecretHeader,
  adminSecretStorageKey,
} from "../use-admin-session";
import { AdminShell } from "../admin-shell";
import { AdminCatalog } from "./admin-catalog";

const fetchMock = vi.fn();

function makeSnapshot(venueName = "smartbar") {
  return {
    cities: [{ id: "city_chicago", name: "Chicago", slug: "chicago" }],
    venues: [
      {
        id: "venue_smartbar",
        citySlug: "chicago",
        name: venueName,
        slug: "smartbar",
        neighborhood: "Wrigleyville",
        address: "3730 N Clark St",
        capacity: 400,
        source: {
          id: "source_smartbar",
          title: "smartbar venue page",
          url: "https://example.com/smartbar",
          lastVerifiedAt: "2026-05-15",
        },
        signals: [
          {
            id: "signal_smartbar_sound",
            venueSlug: "smartbar",
            category: "sound",
            value: "Basement room with house and techno-focused programming.",
            source: {
              id: "source_smartbar",
              title: "smartbar venue page",
              url: "https://example.com/smartbar",
              lastVerifiedAt: "2026-05-15",
            },
          },
        ],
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
        source: {
          id: "source_posthuman",
          title: "Posthuman profile page",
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
    events: [
      {
        id: "event_family_matters",
        citySlug: "chicago",
        title: "Family Matters feat. Posthuman",
        slug: "family-matters-posthuman",
        startsAt: "2026-05-22T02:00:00.000Z",
        venue: { name: venueName, slug: "smartbar", neighborhood: "Wrigleyville" },
        artists: [{ name: "Posthuman", slug: "posthuman" }],
        styles: ["techno", "acid"],
        source: {
          id: "source_event",
          title: "Family Matters event page",
          url: "https://example.com/event",
          lastVerifiedAt: "2026-05-15",
        },
      },
    ],
    sources: [
      {
        id: "source_event",
        title: "Family Matters listing",
        url: "https://example.com/event",
        lastVerifiedAt: "2026-05-15",
      },
    ],
  };
}

beforeEach(() => {
  fetchMock.mockReset();
  global.fetch = fetchMock;
  window.sessionStorage.clear();
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("AdminCatalog workflows", () => {
  it("reuses a stored maintainer secret from sessionStorage on load", async () => {
    window.sessionStorage.setItem(adminSecretStorageKey, "stored-secret");
    fetchMock.mockResolvedValue({ ok: true, json: async () => makeSnapshot() });

    render(
      <AdminShell>
        <AdminCatalog />
      </AdminShell>,
    );

    expect(
      await screen.findByRole("heading", { name: /^venues$/i }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("form", { name: /unlock admin catalog/i }),
    ).not.toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/admin/catalog?city=chicago",
      expect.objectContaining({
        headers: { [adminSecretHeader]: "stored-secret" },
      }),
    );
  });

  it("edits a venue with the expected PATCH payload and reloads updated catalog data", async () => {
    const user = userEvent.setup();
    let currentVenueName = "smartbar";

    fetchMock.mockImplementation((_url: string, init?: RequestInit) => {
      if (!init?.method) {
        return Promise.resolve({
          ok: true,
          json: async () => makeSnapshot(currentVenueName),
        });
      }

      const body = JSON.parse(String(init.body));
      if (init.method === "PATCH" && body.entity === "venue") {
        currentVenueName = body.input.name;
      }

      return Promise.resolve({
        ok: true,
        json: async () => ({ ok: true }),
      });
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
      within(venueRow).getByRole("button", { name: "Edit smartbar" }),
    );
    const editForm = within(venueRow).getByRole("form", {
      name: /edit smartbar/i,
    });
    const nameInput = within(editForm).getByLabelText(/venue name/i);
    await user.clear(nameInput);
    await user.type(nameInput, "smartbar chicago");
    await user.click(
      within(editForm).getByRole("button", { name: /save changes/i }),
    );

    expect(
      await screen.findByRole("listitem", {
        name: /smartbar chicago venue record/i,
      }),
    ).toBeInTheDocument();

    const patchCall = fetchMock.mock.calls.find(
      ([, init]) => (init as RequestInit | undefined)?.method === "PATCH",
    );
    expect(patchCall).toBeDefined();
    expect(JSON.parse(String(patchCall?.[1]?.body))).toEqual({
      entity: "venue",
      id: "venue_smartbar",
      input: {
        name: "smartbar chicago",
        neighborhood: "Wrigleyville",
        address: "3730 N Clark St",
        capacity: 400,
        source: {
          title: "smartbar venue page",
          url: "https://example.com/smartbar",
          lastVerifiedAt: "2026-05-15",
        },
      },
    });
  });

  it("skips DELETE when the maintainer cancels confirmation", async () => {
    const user = userEvent.setup();
    vi.spyOn(window, "confirm").mockReturnValue(false);
    fetchMock.mockResolvedValue({ ok: true, json: async () => makeSnapshot() });

    render(
      <AdminShell>
        <AdminCatalog />
      </AdminShell>,
    );

    const venueRow = await screen.findByRole("listitem", {
      name: /smartbar venue record/i,
    });
    await user.click(within(venueRow).getByRole("button", { name: /delete/i }));

    expect(window.confirm).toHaveBeenCalledWith(
      "Delete smartbar? This cannot be undone.",
    );
    expect(
      fetchMock.mock.calls.some(
        ([, init]) => (init as RequestInit | undefined)?.method === "DELETE",
      ),
    ).toBe(false);
  });
});
