import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import { navigationStub } from "@/test/navigation-stub";

import { AdminCatalog } from "./admin/catalog/admin-catalog";
import { AdminShell } from "./admin/admin-shell";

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

const adminSnapshot = {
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
      bio: "Acid and techno act.",
      styles: ["techno", "acid"],
      showcase: true,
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
  events: [
    {
      id: "event_family_matters",
      citySlug: "chicago",
      title: "Family Matters feat. Posthuman",
      slug: "family-matters-posthuman",
      startsAt: "2026-05-22T02:00:00.000Z",
      venue: { name: "smartbar", slug: "smartbar", neighborhood: "Wrigleyville" },
      artists: [{ name: "Posthuman", slug: "posthuman" }],
      styles: ["techno", "acid"],
      source: {
        id: "source_event",
        title: "Family Matters listing",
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

beforeEach(() => {
  fetchMock.mockReset();
  global.fetch = fetchMock;
  window.sessionStorage.clear();
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("AdminCatalog", () => {
  it("shares admin navigation with the shell and marks Catalog current", async () => {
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

    const nav = screen.getByRole("navigation", { name: /admin navigation/i });
    const main = screen.getByRole("main");

    expect(within(nav).getByRole("link", { name: /catalog/i })).toHaveAttribute(
      "aria-current",
      "page",
    );
    expect(within(nav).getByRole("link", { name: /sources/i })).toHaveAttribute(
      "href",
      "/admin/sources",
    );
    expect(
      await within(main).findByRole("form", {
        name: /^unlock admin$/i,
      }),
    ).toBeInTheDocument();
  });

  it("unlocks protected admin catalog requests with a maintainer secret", async () => {
    const user = userEvent.setup({ delay: null });
    fetchMock.mockImplementation((_url: string, init?: RequestInit) => {
      const headers = new Headers(init?.headers);

      if (
        headers.get("x-sound-city-admin-secret") !== "phase-seven-secret"
      ) {
        return Promise.resolve({
          ok: false,
          status: 401,
          json: async () => ({ error: "Admin secret required" }),
        });
      }

      return Promise.resolve({
        ok: true,
        json: async () => adminSnapshot,
      });
    });

    render(
      <AdminShell>
        <AdminCatalog />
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
      "phase-seven-secret",
    );
    await user.click(
      within(unlockForm).getByRole("button", { name: /unlock admin/i }),
    );

    expect(
      await screen.findByRole("heading", { name: /^venues$/i }),
    ).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/admin/catalog?city=chicago",
      expect.objectContaining({
        headers: expect.objectContaining({
          "x-sound-city-admin-secret": "phase-seven-secret",
        }),
      }),
    );
  });

  it("supports quick scanning, creation, validation feedback, and confirmed deletion", async () => {
    const user = userEvent.setup({ delay: null });
    fetchMock.mockImplementation((url: string, init?: RequestInit) => {
      if (!init?.method) {
        return Promise.resolve({
          ok: true,
          json: async () => adminSnapshot,
        });
      }

      const body = JSON.parse(String(init.body));
      if (body.input?.source?.url === "not-a-url") {
        return Promise.resolve({
          ok: false,
          json: async () => ({ error: "source URL must be a valid URL" }),
        });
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

    expect(
      await screen.findByRole("heading", { name: /admin catalog/i }),
    ).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: /^venues$/i })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: /^artists$/i })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: /^events$/i })).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: /source provenance/i }),
    ).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "New venue" }));
    const createVenue = screen.getByRole("form", { name: /^create venue$/i });
    await user.type(within(createVenue).getByLabelText(/venue name/i), "Admin Loft");
    await user.type(within(createVenue).getByLabelText(/venue slug/i), "admin-loft");
    await user.type(within(createVenue).getByLabelText(/neighborhood/i), "Pilsen");
    await user.type(within(createVenue).getByLabelText(/address/i), "123 Admin Ave");
    await user.type(within(createVenue).getByLabelText(/capacity/i), "180");
    await user.type(
      within(createVenue).getByLabelText(/source title/i),
      "Admin Loft calendar",
    );
    await user.type(
      within(createVenue).getByLabelText(/source url/i),
      "https://example.com/admin-loft",
    );
    await user.type(
      within(createVenue).getByLabelText(/last verified/i),
      "2026-05-19",
    );
    await user.click(within(createVenue).getByRole("button", { name: /create/i }));

    expect(fetchMock).toHaveBeenCalledWith(
      "/api/admin/catalog",
      expect.objectContaining({
        method: "POST",
        body: expect.stringContaining('"entity":"venue"'),
      }),
    );

    await user.click(screen.getByRole("button", { name: "New artist link" }));
    const createLink = screen.getByRole("form", {
      name: /^create artist link$/i,
    });
    await user.selectOptions(within(createLink).getByLabelText("Artist"), "Posthuman");
    await user.type(within(createLink).getByLabelText(/^label$/i), "Broken link");
    await user.type(
      within(createLink).getByLabelText(/^link url$/i),
      "https://example.com/link",
    );
    await user.type(
      within(createLink).getByLabelText(/source title/i),
      "Broken source",
    );
    await user.type(within(createLink).getByLabelText(/source url/i), "not-a-url");
    await user.type(
      within(createLink).getByLabelText(/last verified/i),
      "2026-05-19",
    );
    await user.click(within(createLink).getByRole("button", { name: /create/i }));

    expect(
      await screen.findByRole("alert", { name: /admin error/i }),
    ).toHaveTextContent(/valid url/i);

    const eventRow = screen.getByRole("listitem", {
      name: /family matters feat\. posthuman/i,
    });
    await user.click(
      within(eventRow).getByRole("button", { name: /^delete family matters/i }),
    );
    await user.click(
      within(eventRow).getByRole("button", {
        name: /^confirm delete family matters/i,
      }),
    );

    expect(fetchMock).toHaveBeenCalledWith(
      "/api/admin/catalog",
      expect.objectContaining({
        method: "DELETE",
        body: expect.stringContaining('"entity":"event"'),
      }),
    );
  });
});
