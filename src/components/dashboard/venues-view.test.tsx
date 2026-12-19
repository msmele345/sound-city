import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import VenuesPage from "@/app/(public)/venues/page";
import { navigationStub } from "@/test/navigation-stub";

import { PublicShell } from "./public-shell";

const fetchMock = vi.fn();

beforeEach(() => {
  fetchMock.mockReset();
  global.fetch = fetchMock;
  window.localStorage.clear();
  navigationStub.pathname = "/venues";
});

describe("Venues route", () => {
  it("announces venue loading with skeleton rows", () => {
    fetchMock.mockReturnValue(new Promise(() => undefined));

    render(
      <PublicShell>
        <VenuesPage />
      </PublicShell>,
    );

    const loading = screen.getByRole("status", {
      name: /loading venue directory/i,
    });
    expect(loading).toHaveAttribute("aria-busy", "true");
    expect(
      within(loading).getAllByRole("listitem", { hidden: true }).length,
    ).toBeGreaterThan(0);
  });

  it("renders the venue directory", async () => {
    fetchMock.mockImplementation((url: string) => {
      if (url === "/api/catalog/events?city=chicago") {
        return Promise.resolve({
          ok: true,
          json: async () => ({
            events: [
              {
                id: "event_posthuman",
                title: "Family Matters feat. Posthuman",
                startsAt: "2026-05-22T02:00:00.000Z",
                venue: {
                  name: "smartbar",
                  slug: "smartbar",
                  neighborhood: "Wrigleyville",
                  capacity: 400,
                },
                artists: [{ name: "Posthuman", slug: "posthuman" }],
                styles: ["techno", "acid"],
                source: {
                  title: "Family Matters listing",
                  url: "https://example.com/event",
                  lastVerifiedAt: "2026-05-15",
                },
              },
            ],
          }),
        });
      }

      if (url === "/api/catalog/venues?city=chicago") {
        return Promise.resolve({
          ok: true,
          json: async () => ({
            venues: [
              {
                id: "venue_smartbar",
                citySlug: "chicago",
                name: "smartbar",
                slug: "smartbar",
                neighborhood: "Wrigleyville",
                address: "3730 N Clark St, Chicago, IL 60613",
                capacity: 400,
                source: {
                  title: "smartbar venue page",
                  url: "https://example.com/smartbar",
                  lastVerifiedAt: "2026-05-15",
                },
                signals: [
                  {
                    id: "signal_smartbar_sound",
                    category: "sound",
                    value: "Basement room with house and techno-focused programming.",
                    source: {
                      title: "smartbar venue page",
                      url: "https://example.com/smartbar",
                      lastVerifiedAt: "2026-05-15",
                    },
                  },
                ],
              },
            ],
          }),
        });
      }

      return Promise.resolve({ ok: true, json: async () => ({}) });
    });

    render(
      <PublicShell>
        <VenuesPage />
      </PublicShell>,
    );

    expect(fetchMock).toHaveBeenCalledWith("/api/catalog/venues?city=chicago");

    const venues = screen.getByRole("region", { name: /venue signals/i });
    expect(
      await within(venues).findByRole("heading", { name: /smartbar/i }),
    ).toBeInTheDocument();
    expect(within(venues).getByText(/wrigleyville/i)).toBeInTheDocument();
    expect(
      within(venues).getByText(/basement room with house/i),
    ).toBeInTheDocument();
    expect(
      within(venues).getByRole("heading", {
        name: /family matters feat\. posthuman/i,
      }),
    ).toBeInTheDocument();
    expect(
      within(venues).getByRole("link", { name: /^family matters$/i }),
    ).toHaveAttribute("href", "https://example.com/event");

    const smartbarEntry = within(venues)
      .getByRole("heading", { name: /^smartbar$/i })
      .closest("li");
    expect(smartbarEntry).toHaveAttribute("id", "venue-smartbar");
    expect(smartbarEntry?.className).toContain("scroll-mt-36");
    expect(smartbarEntry?.className).toContain("sm:scroll-mt-24");

    const artistCrossLink = within(smartbarEntry!).getByRole("link", {
      name: /^posthuman on artists$/i,
    });
    expect(artistCrossLink).toHaveAttribute("href", "/artists#artist-posthuman");
  });

  it("scrolls to a venue anchor once the directory finishes loading", async () => {
    const scrollIntoView = vi.fn();
    const originalScrollIntoView = Element.prototype.scrollIntoView;
    Element.prototype.scrollIntoView = scrollIntoView;
    window.history.replaceState(null, "", "/venues#venue-smartbar");

    fetchMock.mockImplementation((url: string) => {
      if (url === "/api/catalog/venues?city=chicago") {
        return Promise.resolve({
          ok: true,
          json: async () => ({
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
                  title: "smartbar venue page",
                  url: "https://example.com/smartbar",
                  lastVerifiedAt: "2026-05-15",
                },
                signals: [],
              },
            ],
          }),
        });
      }
      return Promise.resolve({ ok: true, json: async () => ({ events: [] }) });
    });

    try {
      render(
        <PublicShell>
          <VenuesPage />
        </PublicShell>,
      );

      await screen.findByRole("heading", { name: /^smartbar$/i });
      await waitFor(() => expect(scrollIntoView).toHaveBeenCalledTimes(1));
    } finally {
      window.history.replaceState(null, "", "/");
      Element.prototype.scrollIntoView = originalScrollIntoView;
    }
  });

  it("shows each venue's provenance as a source trust line", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-06-15T16:00:00.000Z"));
    const venue = (id: string, name: string, source: Record<string, string>) => ({
      id,
      citySlug: "chicago",
      name,
      slug: id,
      neighborhood: "Wrigleyville",
      address: "3730 N Clark St",
      capacity: 400,
      source,
      signals: [],
    });
    fetchMock.mockImplementation((url: string) => {
      if (url === "/api/catalog/venues?city=chicago") {
        return Promise.resolve({
          ok: true,
          json: async () => ({
            venues: [
              venue("venue_smartbar", "smartbar", {
                title: "Smartbar Chicago venue page",
                url: "https://www.smartbarchicago.com/about",
                lastVerifiedAt: "2026-05-15",
              }),
              venue("venue_unsafe", "Unsafe Room", {
                title: "Back Door listing",
                url: "javascript:alert(1)",
                lastVerifiedAt: "2025-03-02",
              }),
            ],
          }),
        });
      }
      return Promise.resolve({ ok: true, json: async () => ({ events: [] }) });
    });

    try {
      render(
        <PublicShell>
          <VenuesPage />
        </PublicShell>,
      );

      const venues = screen.getByRole("region", { name: /venue signals/i });
      const smartbar = (
        await within(venues).findByRole("heading", { name: /^smartbar$/i })
      ).closest("li");
      expect(smartbar).not.toBeNull();
      expect(within(smartbar!).getByText(/^verified may 15$/i)).toBeInTheDocument();
      const link = within(smartbar!).getByRole("link", { name: "Smartbar" });
      expect(link).toHaveAttribute("href", "https://www.smartbarchicago.com/about");
      expect(link).toHaveAttribute("target", "_blank");
      expect(link).toHaveAttribute("rel", "noreferrer");
      expect(link.className).toContain("min-h-9");
      expect(link.className).toContain("pointer-coarse:min-h-11");
      expect(
        within(smartbar!).queryByRole("link", { name: /venue page/i }),
      ).not.toBeInTheDocument();

      const unsafe = within(venues)
        .getByRole("heading", { name: /^unsafe room$/i })
        .closest("li");
      expect(unsafe).not.toBeNull();
      expect(within(unsafe!).getByText(/^verified mar 2, 2025$/i)).toBeInTheDocument();
      expect(within(unsafe!).getByText("Back Door")).not.toHaveAttribute("href");
      expect(within(unsafe!).queryByRole("link")).not.toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }
  });

  it("collapses each venue's later events behind a disclosure", async () => {
    const user = userEvent.setup({ delay: null });
    const source = {
      title: "Listing",
      url: "https://example.com/event",
      lastVerifiedAt: "2026-05-15",
    };
    fetchMock.mockImplementation((url: string) => {
      if (url === "/api/catalog/events?city=chicago") {
        return Promise.resolve({
          ok: true,
          json: async () => ({
            events: [
              {
                id: "event_later",
                title: "Later Night",
                startsAt: "2026-05-30T02:00:00.000Z",
                venue: { name: "smartbar", slug: "smartbar", neighborhood: "Wrigleyville" },
                artists: [{ name: "Posthuman" }],
                styles: ["techno"],
                source,
              },
              {
                id: "event_first",
                title: "First Night",
                startsAt: "2026-05-22T02:00:00.000Z",
                venue: { name: "smartbar", slug: "smartbar", neighborhood: "Wrigleyville" },
                artists: [{ name: "Posthuman" }],
                styles: ["techno"],
                source,
              },
              {
                id: "event_middle",
                title: "Middle Night",
                startsAt: "2026-05-24T02:00:00.000Z",
                venue: { name: "smartbar", slug: "smartbar", neighborhood: "Wrigleyville" },
                artists: [{ name: "Posthuman" }],
                styles: ["techno"],
                source,
              },
            ],
          }),
        });
      }
      if (url === "/api/catalog/venues?city=chicago") {
        return Promise.resolve({
          ok: true,
          json: async () => ({
            venues: [
              {
                id: "venue_smartbar",
                name: "smartbar",
                slug: "smartbar",
                neighborhood: "Wrigleyville",
                address: "3730 N Clark St",
                capacity: 400,
                source: {
                  title: "smartbar venue page",
                  url: "https://example.com/smartbar",
                  lastVerifiedAt: "2026-05-15",
                },
                signals: [],
              },
            ],
          }),
        });
      }
      return Promise.resolve({ ok: true, json: async () => ({}) });
    });

    render(
      <PublicShell>
        <VenuesPage />
      </PublicShell>,
    );

    const venues = screen.getByRole("region", { name: /venue signals/i });
    expect(
      await within(venues).findByRole("heading", { name: /first night/i }),
    ).toBeInTheDocument();
    expect(within(venues).getByText(/3 upcoming/i)).toBeInTheDocument();
    expect(
      within(venues).queryByRole("heading", { name: /middle night/i }),
    ).not.toBeInTheDocument();
    expect(
      within(venues).queryByRole("heading", { name: /later night/i }),
    ).not.toBeInTheDocument();

    const disclosure = within(venues).getByRole("button", { name: /show 2 more/i });
    expect(disclosure).toHaveAttribute("aria-expanded", "false");
    await user.click(disclosure);
    expect(disclosure).toHaveAttribute("aria-expanded", "true");
    expect(
      within(venues).getByRole("heading", { name: /middle night/i }),
    ).toBeInTheDocument();
    expect(
      within(venues).getByRole("heading", { name: /later night/i }),
    ).toBeInTheDocument();
  });

  it("retries a failed venue directory", async () => {
    const user = userEvent.setup({ delay: null });
    let venueCalls = 0;
    fetchMock.mockImplementation((url: string) => {
      if (url === "/api/catalog/venues?city=chicago") {
        venueCalls += 1;
        if (venueCalls === 1) {
          return Promise.resolve({ ok: false, json: async () => ({}) });
        }
        return Promise.resolve({
          ok: true,
          json: async () => ({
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
                  title: "Venue source",
                  url: "https://example.com/smartbar",
                  lastVerifiedAt: "2026-05-15",
                },
                signals: [],
              },
            ],
          }),
        });
      }
      return Promise.resolve({
        ok: true,
        json: async () => ({ events: [], artists: [], artist: null }),
      });
    });

    render(
      <PublicShell>
        <VenuesPage />
      </PublicShell>,
    );

    const venues = screen.getByRole("region", { name: /venue signals/i });
    expect(
      await within(venues).findByText(/venue signals are unavailable/i),
    ).toBeInTheDocument();
    await user.click(within(venues).getByRole("button", { name: /^retry$/i }));
    expect(
      await within(venues).findByRole("heading", { name: /smartbar/i }),
    ).toBeInTheDocument();
    expect(venueCalls).toBe(2);
  });
});

describe("Venues quick search", () => {
  const sampleVenues = [
    {
      id: "venue_smartbar",
      citySlug: "chicago",
      name: "smartbar",
      slug: "smartbar",
      neighborhood: "Wrigleyville",
      address: "3730 N Clark St, Chicago, IL 60613",
      capacity: 400,
      source: {
        title: "smartbar venue page",
        url: "https://example.com/smartbar",
        lastVerifiedAt: "2026-05-15",
      },
      signals: [
        {
          id: "signal_smartbar_sound",
          category: "sound",
          value: "Funktion-One rig tuned for deep basement low end.",
          source: {
            title: "smartbar venue page",
            url: "https://example.com/smartbar",
            lastVerifiedAt: "2026-05-15",
          },
        },
      ],
    },
    {
      id: "venue_podlasie",
      citySlug: "chicago",
      name: "Podlasie Club",
      slug: "podlasie-club",
      neighborhood: "Avondale",
      address: "2918 N Central Park Ave, Chicago, IL 60618",
      capacity: 150,
      source: {
        title: "Podlasie venue page",
        url: "https://example.com/podlasie",
        lastVerifiedAt: "2026-05-15",
      },
      signals: [
        {
          id: "signal_podlasie_room",
          category: "room",
          value: "Wood-paneled Polish hall with an intimate dance floor.",
          source: {
            title: "Podlasie venue page",
            url: "https://example.com/podlasie",
            lastVerifiedAt: "2026-05-15",
          },
        },
      ],
    },
  ];

  function serveVenues() {
    fetchMock.mockImplementation((url: string) => {
      if (url === "/api/catalog/venues?city=chicago") {
        return Promise.resolve({
          ok: true,
          json: async () => ({ venues: sampleVenues }),
        });
      }
      return Promise.resolve({
        ok: true,
        json: async () => ({ events: [], artists: [], artist: null }),
      });
    });
  }

  function renderVenues() {
    return render(
      <PublicShell>
        <VenuesPage />
      </PublicShell>,
    );
  }

  it("filters venues case-insensitively by name, neighborhood, address, and signal text without extra fetches", async () => {
    const user = userEvent.setup({ delay: null });
    serveVenues();

    renderVenues();

    const venues = screen.getByRole("region", { name: /venue signals/i });
    await within(venues).findByRole("heading", { name: /^smartbar$/i });
    const fetchesAfterLoad = fetchMock.mock.calls.length;

    const search = within(venues).getByLabelText(/filter venues/i);

    // Match by venue name
    await user.type(search, "PODLASIE");
    expect(within(venues).getByRole("heading", { name: /^podlasie club$/i })).toBeInTheDocument();
    expect(within(venues).queryByRole("heading", { name: /^smartbar$/i })).toBeNull();

    // Match by neighborhood
    await user.clear(search);
    await user.type(search, "wrigleyville");
    expect(within(venues).getByRole("heading", { name: /^smartbar$/i })).toBeInTheDocument();
    expect(within(venues).queryByRole("heading", { name: /^podlasie club$/i })).toBeNull();

    // Match by address
    await user.clear(search);
    await user.type(search, "central park ave");
    expect(within(venues).getByRole("heading", { name: /^podlasie club$/i })).toBeInTheDocument();
    expect(within(venues).queryByRole("heading", { name: /^smartbar$/i })).toBeNull();

    // Match by venue signal text
    await user.clear(search);
    await user.type(search, "FUNKTION-ONE");
    expect(within(venues).getByRole("heading", { name: /^smartbar$/i })).toBeInTheDocument();
    expect(within(venues).queryByRole("heading", { name: /^podlasie club$/i })).toBeNull();

    expect(fetchMock).toHaveBeenCalledTimes(fetchesAfterLoad);
  });

  it("clears via Clear button with focus return, clears via Escape, and shows a query empty state", async () => {
    const user = userEvent.setup({ delay: null });
    serveVenues();

    renderVenues();

    const venues = screen.getByRole("region", { name: /venue signals/i });
    await within(venues).findByRole("heading", { name: /^smartbar$/i });

    const search = within(venues).getByLabelText(/filter venues/i);
    expect(within(venues).queryByRole("button", { name: /^clear$/i })).toBeNull();

    await user.type(search, "avondale");
    await user.click(within(venues).getByRole("button", { name: /^clear$/i }));
    expect(search).toHaveValue("");
    expect(search).toHaveFocus();
    expect(within(venues).getByRole("heading", { name: /^smartbar$/i })).toBeInTheDocument();

    await user.type(search, "clark");
    await user.keyboard("{Escape}");
    expect(search).toHaveValue("");
    expect(search).toHaveFocus();

    await user.type(search, "pilsen");
    expect(
      within(venues).getByText(/no venue matches for "pilsen"\./i),
    ).toBeInTheDocument();
    expect(within(venues).queryByRole("heading", { name: /^smartbar$/i })).toBeNull();

    await user.click(within(venues).getByRole("button", { name: /^clear filter$/i }));
    expect(search).toHaveValue("");
    expect(search).toHaveFocus();
    expect(within(venues).getByRole("heading", { name: /^smartbar$/i })).toBeInTheDocument();
    expect(within(venues).getByRole("heading", { name: /^podlasie club$/i })).toBeInTheDocument();
  });
});
