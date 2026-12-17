import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import EventsPage from "@/app/(public)/events/page";
import { navigationStub } from "@/test/navigation-stub";

import { HomeView } from "./home-view";
import { PublicShell } from "./public-shell";

const fetchMock = vi.fn();

beforeEach(() => {
  fetchMock.mockReset();
  global.fetch = fetchMock;
  window.localStorage.clear();
  navigationStub.pathname = "/events";
});

function renderEvents() {
  return render(
    <PublicShell>
      <EventsPage />
    </PublicShell>,
  );
}

describe("Events route", () => {
  it("groups the feed by day and labels today and tomorrow", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-05-21T18:00:00.000Z"));
    fetchMock.mockResolvedValue({
      ok: true,
      json: async () => ({
        city: { slug: "chicago" },
        events: [
          {
            id: "event_weekend",
            title: "Weekend",
            startsAt: "2026-05-24T03:00:00.000Z",
            venue: { name: "Spybar", neighborhood: "River North" },
            artists: [],
            styles: ["house"],
            source: {
              title: "Listing",
              url: "https://example.com/weekend",
              lastVerifiedAt: "2026-05-15",
            },
          },
          {
            id: "event_late",
            title: "Late Set",
            startsAt: "2026-05-22T02:00:00.000Z",
            venue: { name: "smartbar", neighborhood: "Wrigleyville" },
            artists: [],
            styles: ["techno"],
            source: {
              title: "Listing",
              url: "https://example.com/late",
              lastVerifiedAt: "2026-05-15",
            },
          },
          {
            id: "event_next",
            title: "Next Night",
            startsAt: "2026-05-23T03:00:00.000Z",
            venue: { name: "Podlasie Club", neighborhood: "Avondale" },
            artists: [],
            styles: ["house"],
            source: {
              title: "Listing",
              url: "https://example.com/next",
              lastVerifiedAt: "2026-05-15",
            },
          },
          {
            id: "event_later",
            title: "Later Set",
            startsAt: "2026-05-22T04:30:00.000Z",
            venue: { name: "smartbar", neighborhood: "Wrigleyville" },
            artists: [],
            styles: ["techno"],
            source: {
              title: "Listing",
              url: "https://example.com/later",
              lastVerifiedAt: "2026-05-15",
            },
          },
        ],
      }),
    });

    try {
      renderEvents();
      const feed = screen.getByRole("region", { name: /latest events/i });
      const tonight = await within(feed).findByRole("heading", { name: /^tonight$/i });
      const tomorrow = within(feed).getByRole("heading", { name: /^tomorrow$/i });
      const laterDay = within(feed).getByRole("heading", { name: /^sat, may 23$/i });
      const late = within(feed).getByRole("heading", { name: /^late set$/i });
      const later = within(feed).getByRole("heading", { name: /^later set$/i });
      const next = within(feed).getByRole("heading", { name: /^next night$/i });
      const weekend = within(feed).getByRole("heading", { name: /^weekend$/i });

      expect(within(feed).getAllByRole("heading", { name: /^tonight$/i })).toHaveLength(1);
      expect(tonight.compareDocumentPosition(late) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
      expect(late.compareDocumentPosition(later) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
      expect(later.compareDocumentPosition(tomorrow) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
      expect(tomorrow.compareDocumentPosition(next) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
      expect(next.compareDocumentPosition(laterDay) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
      expect(laterDay.compareDocumentPosition(weekend) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
      expect(within(feed).queryByText(/nothing on tonight/i)).not.toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }
  });

  it("loads upcoming Chicago events from the catalog API", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-06-15T16:00:00.000Z"));
    try {
      fetchMock.mockResolvedValue({
        ok: true,
        json: async () => ({
          city: { slug: "chicago" },
          events: [
            {
              id: "event_family_matters_posthuman",
              title: "Family Matters feat. Posthuman",
              startsAt: "2026-05-22T02:00:00.000Z",
              venue: {
                name: "smartbar",
                neighborhood: "Wrigleyville",
              },
              artists: [{ name: "Posthuman" }],
              styles: ["techno", "house"],
              source: {
                title: "Resident Advisor listing",
                url: "https://ra.co/events/2412925",
                lastVerifiedAt: "2026-05-15",
              },
            },
          ],
        }),
      });

      renderEvents();

      expect(fetchMock).toHaveBeenCalledWith("/api/catalog/events?city=chicago");
      const latestEvents = screen.getByRole("region", {
        name: /latest events/i,
      });
      const eventHeading = await within(latestEvents).findByRole("heading", {
        name: /family matters feat\. posthuman/i,
      });
      const eventRow = eventHeading.closest("li");
      expect(eventRow).not.toBeNull();
      expect(within(eventRow!).getByText(/smartbar/i)).toBeInTheDocument();
      expect(within(eventRow!).getByText(/wrigleyville/i)).toBeInTheDocument();
      expect(within(eventRow!).getAllByText(/posthuman/i)).toHaveLength(2);
      expect(within(eventRow!).getByText(/techno \/ house/i)).toBeInTheDocument();
      expect(within(eventRow!).getByText(/^verified may 15$/i)).toBeInTheDocument();
      const source = within(eventRow!).getByRole("link", { name: /^resident advisor$/i });
      expect(source).toHaveAttribute("href", "https://ra.co/events/2412925");
      expect(source).toHaveAccessibleName("Resident Advisor");
    } finally {
      vi.useRealTimers();
    }
  });

  it("opens a linked style filter from the url", async () => {
    navigationStub.search = "style=techno";
    fetchMock.mockResolvedValue({
      ok: true,
      json: async () => ({
        city: { slug: "chicago" },
        events: [
          {
            id: "event_house",
            title: "House Night",
            startsAt: "2026-05-23T02:00:00.000Z",
            venue: { name: "Podlasie Club", neighborhood: "Avondale" },
            artists: [{ name: "Local House Selector" }],
            styles: ["house"],
            source: {
              title: "House listing",
              url: "https://example.com/house",
              lastVerifiedAt: "2026-05-15",
            },
          },
          {
            id: "event_techno",
            title: "Techno Night",
            startsAt: "2026-05-24T02:00:00.000Z",
            venue: { name: "smartbar", neighborhood: "Wrigleyville" },
            artists: [{ name: "Local Techno Selector" }],
            styles: ["techno"],
            source: {
              title: "Techno listing",
              url: "https://example.com/techno",
              lastVerifiedAt: "2026-05-15",
            },
          },
        ],
      }),
    });

    renderEvents();

    const latestEvents = screen.getByRole("region", {
      name: /latest events/i,
    });
    expect(
      await within(latestEvents).findByRole("heading", { name: /techno night/i }),
    ).toBeInTheDocument();
    expect(
      within(latestEvents).queryByRole("heading", { name: /house night/i }),
    ).not.toBeInTheDocument();
    expect(
      within(latestEvents).getByRole("button", { name: /^techno$/i }),
    ).toHaveAttribute("aria-pressed", "true");

    const nav = screen.getByRole("navigation", { name: /primary navigation/i });
    expect(within(nav).getByRole("link", { name: /for you/i })).toHaveAttribute(
      "href",
      "/",
    );
    expect(within(nav).getByRole("link", { name: /events/i })).toHaveAttribute(
      "href",
      "/events?style=techno",
    );
    expect(within(nav).getByRole("link", { name: /artists/i })).toHaveAttribute(
      "href",
      "/artists?style=techno",
    );
  });

  it("writes the style filter into the url", async () => {
    const user = userEvent.setup({ delay: null });
    fetchMock.mockResolvedValue({
      ok: true,
      json: async () => ({
        city: { slug: "chicago" },
        events: [
          {
            id: "event_house",
            title: "House Night",
            startsAt: "2026-05-23T02:00:00.000Z",
            venue: { name: "Podlasie Club", neighborhood: "Avondale" },
            artists: [{ name: "Local House Selector" }],
            styles: ["house"],
            source: {
              title: "House listing",
              url: "https://example.com/house",
              lastVerifiedAt: "2026-05-15",
            },
          },
          {
            id: "event_techno",
            title: "Techno Night",
            startsAt: "2026-05-24T02:00:00.000Z",
            venue: { name: "smartbar", neighborhood: "Wrigleyville" },
            artists: [{ name: "Local Techno Selector" }],
            styles: ["techno"],
            source: {
              title: "Techno listing",
              url: "https://example.com/techno",
              lastVerifiedAt: "2026-05-15",
            },
          },
        ],
      }),
    });

    renderEvents();

    const latestEvents = screen.getByRole("region", {
      name: /latest events/i,
    });
    expect(
      await within(latestEvents).findByRole("heading", { name: /house night/i }),
    ).toBeInTheDocument();
    expect(
      within(latestEvents).getByRole("heading", { name: /techno night/i }),
    ).toBeInTheDocument();

    await user.click(
      within(latestEvents).getByRole("button", { name: /^techno$/i }),
    );

    expect(navigationStub.replace).toHaveBeenCalledWith("/events?style=techno", {
      scroll: false,
    });
  });

  it("saves and unsaves an event from the feed", async () => {
    const user = userEvent.setup({ delay: null });
    fetchMock.mockResolvedValue({
      ok: true,
      json: async () => ({
        city: { slug: "chicago" },
        events: [
          {
            id: "event_lemtom",
            title: "Lemtom",
            startsAt: "2026-05-24T03:00:00.000Z",
            venue: { name: "Spybar", neighborhood: "River West" },
            artists: [{ name: "Lemtom" }],
            styles: ["house"],
            source: {
              title: "Resident Advisor listing",
              url: "https://example.com/lemtom",
              lastVerifiedAt: "2026-05-15",
            },
          },
        ],
      }),
    });

    renderEvents();

    const latestEvents = screen.getByRole("region", { name: /latest events/i });
    const row = (
      await within(latestEvents).findByRole("heading", { name: /^lemtom$/i })
    ).closest("li");
    expect(row).not.toBeNull();

    await user.click(within(row!).getByRole("button", { name: /^save$/i }));

    expect(within(row!).getByRole("button", { name: /^saved$/i })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(within(row!).getByRole("heading", { name: /^lemtom$/i })).toBeInTheDocument();
    expect(
      JSON.parse(window.localStorage.getItem("sound-city.local-profile.v1") ?? "{}")
        .actions.savedEventIds,
    ).toContain("event_lemtom");

    await user.click(within(row!).getByRole("button", { name: /^saved$/i }));

    expect(within(row!).getByRole("button", { name: /^save$/i })).toHaveAttribute(
      "aria-pressed",
      "false",
    );
  });

  it("keeps a dismissed event in the feed with restore and removes it from recommendations", async () => {
    const user = userEvent.setup({ delay: null });
    fetchMock.mockResolvedValue({
      ok: true,
      json: async () => ({
        city: { slug: "chicago" },
        events: [
          {
            id: "event_lemtom",
            title: "Lemtom",
            startsAt: "2026-05-24T03:00:00.000Z",
            venue: { name: "Spybar", neighborhood: "River West", capacity: 200 },
            artists: [{ name: "Lemtom" }],
            styles: ["house"],
            source: {
              title: "Resident Advisor listing",
              url: "https://example.com/lemtom",
              lastVerifiedAt: "2026-05-15",
            },
          },
        ],
      }),
    });

    render(
      <PublicShell>
        <HomeView />
        <EventsPage />
      </PublicShell>,
    );

    const feed = screen.getByRole("region", { name: /latest events/i });
    const row = (await within(feed).findByRole("heading", { name: /^lemtom$/i })).closest(
      "li",
    );
    expect(row).not.toBeNull();
    const recommended = screen.getByRole("region", { name: /for you/i });
    expect(
      within(recommended).getByRole("heading", { name: /^lemtom$/i }),
    ).toBeInTheDocument();

    await user.click(within(row!).getByRole("button", { name: /^dismiss$/i }));

    expect(within(feed).getByRole("heading", { name: /^lemtom$/i })).toBeInTheDocument();
    expect(within(row!).getByRole("button", { name: /^restore$/i })).toBeInTheDocument();
    expect(
      within(row!).queryByRole("button", { name: /^dismiss$/i }),
    ).not.toBeInTheDocument();
    expect(
      within(recommended).queryByRole("heading", { name: /^lemtom$/i }),
    ).not.toBeInTheDocument();
    expect(
      JSON.parse(window.localStorage.getItem("sound-city.local-profile.v1") ?? "{}")
        .actions.dismissedEventIds,
    ).toContain("event_lemtom");

    await user.click(within(row!).getByRole("button", { name: /^restore$/i }));

    expect(within(row!).getByRole("button", { name: /^dismiss$/i })).toBeInTheDocument();
    expect(
      within(recommended).getByRole("heading", { name: /^lemtom$/i }),
    ).toBeInTheDocument();
  });

  it("toggles attended on a feed row and removes it from recommendations while pressed", async () => {
    const user = userEvent.setup({ delay: null });
    fetchMock.mockResolvedValue({
      ok: true,
      json: async () => ({
        city: { slug: "chicago" },
        events: [
          {
            id: "event_lemtom",
            title: "Lemtom",
            startsAt: "2026-05-24T03:00:00.000Z",
            venue: { name: "Spybar", neighborhood: "River West", capacity: 200 },
            artists: [{ name: "Lemtom" }],
            styles: ["house"],
            source: {
              title: "Resident Advisor listing",
              url: "https://example.com/lemtom",
              lastVerifiedAt: "2026-05-15",
            },
          },
        ],
      }),
    });

    render(
      <PublicShell>
        <HomeView />
        <EventsPage />
      </PublicShell>,
    );

    const feed = screen.getByRole("region", { name: /latest events/i });
    const row = (await within(feed).findByRole("heading", { name: /^lemtom$/i })).closest(
      "li",
    );
    expect(row).not.toBeNull();
    const recommended = screen.getByRole("region", { name: /for you/i });

    await user.click(within(row!).getByRole("button", { name: /^attended$/i }));

    expect(within(row!).getByRole("button", { name: /^attended$/i })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(within(feed).getByRole("heading", { name: /^lemtom$/i })).toBeInTheDocument();
    expect(
      within(recommended).queryByRole("heading", { name: /^lemtom$/i }),
    ).not.toBeInTheDocument();
    expect(
      within(recommended).queryByRole("button", { name: /^attended$/i }),
    ).not.toBeInTheDocument();

    await user.click(within(row!).getByRole("button", { name: /^attended$/i }));

    expect(within(row!).getByRole("button", { name: /^attended$/i })).toHaveAttribute(
      "aria-pressed",
      "false",
    );
    expect(
      within(recommended).getByRole("heading", { name: /^lemtom$/i }),
    ).toBeInTheDocument();
  });

  it("announces each feed action in a polite status", async () => {
    const user = userEvent.setup({ delay: null });
    fetchMock.mockResolvedValue({
      ok: true,
      json: async () => ({
        city: { slug: "chicago" },
        events: [
          {
            id: "event_lemtom",
            title: "Lemtom",
            startsAt: "2026-05-24T03:00:00.000Z",
            venue: { name: "Spybar", neighborhood: "River West", capacity: 200 },
            artists: [{ name: "Lemtom" }],
            styles: ["house"],
            source: {
              title: "Resident Advisor listing",
              url: "https://example.com/lemtom",
              lastVerifiedAt: "2026-05-15",
            },
          },
        ],
      }),
    });

    renderEvents();

    const row = (
      await screen.findByRole("heading", { name: /^lemtom$/i })
    ).closest("li");
    expect(row).not.toBeNull();

    await user.click(within(row!).getByRole("button", { name: /^save$/i }));
    const status = screen.getByRole("status");
    expect(status).toHaveTextContent("Saved Lemtom at Spybar");
    const nav = screen.getByRole("navigation", { name: /primary navigation/i });
    expect(nav.querySelector("[aria-live]")).toBeNull();
    expect(screen.getAllByRole("status")).toHaveLength(1);

    await user.click(within(row!).getByRole("button", { name: /^saved$/i }));
    expect(status).toHaveTextContent("Removed Lemtom at Spybar");

    await user.click(within(row!).getByRole("button", { name: /^dismiss$/i }));
    expect(status).toHaveTextContent("Dismissed Lemtom at Spybar");

    await user.click(within(row!).getByRole("button", { name: /^restore$/i }));
    expect(status).toHaveTextContent("Restored Lemtom at Spybar");

    await user.click(within(row!).getByRole("button", { name: /^attended$/i }));
    expect(status).toHaveTextContent("Attended Lemtom at Spybar");

    await user.click(within(row!).getByRole("button", { name: /^attended$/i }));
    expect(status).toHaveTextContent("Removed attended Lemtom at Spybar");
  });

  it("undoes a dismiss and restores the previous saved state until the next action or navigation", async () => {
    const user = userEvent.setup({ delay: null });
    fetchMock.mockResolvedValue({
      ok: true,
      json: async () => ({
        city: { slug: "chicago" },
        events: [
          {
            id: "event_lemtom",
            title: "Lemtom",
            startsAt: "2026-05-24T03:00:00.000Z",
            venue: { name: "Spybar", neighborhood: "River West", capacity: 200 },
            artists: [{ name: "Lemtom" }],
            styles: ["house"],
            source: {
              title: "Resident Advisor listing",
              url: "https://example.com/lemtom",
              lastVerifiedAt: "2026-05-15",
            },
          },
        ],
      }),
    });

    const { rerender } = renderEvents();
    const row = (
      await screen.findByRole("heading", { name: /^lemtom$/i })
    ).closest("li");
    expect(row).not.toBeNull();

    await user.click(within(row!).getByRole("button", { name: /^save$/i }));
    await user.click(within(row!).getByRole("button", { name: /^dismiss$/i }));

    const status = screen.getByRole("status");
    expect(status).toHaveTextContent("Dismissed Lemtom at Spybar");
    await user.click(within(status).getByRole("button", { name: /^undo$/i }));

    expect(within(row!).getByRole("button", { name: /^saved$/i })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(within(row!).getByRole("button", { name: /^dismiss$/i })).toBeInTheDocument();
    expect(
      within(status).queryByRole("button", { name: /^undo$/i }),
    ).not.toBeInTheDocument();
    expect(
      JSON.parse(window.localStorage.getItem("sound-city.local-profile.v1") ?? "{}")
        .actions.dismissedEventIds ?? [],
    ).not.toContain("event_lemtom");

    await user.click(within(row!).getByRole("button", { name: /^saved$/i }));
    await user.click(within(row!).getByRole("button", { name: /^dismiss$/i }));
    await user.click(within(status).getByRole("button", { name: /^undo$/i }));
    expect(within(row!).getByRole("button", { name: /^save$/i })).toHaveAttribute(
      "aria-pressed",
      "false",
    );

    await user.click(within(row!).getByRole("button", { name: /^dismiss$/i }));
    await user.click(within(row!).getByRole("button", { name: /^attended$/i }));
    expect(
      within(status).queryByRole("button", { name: /^undo$/i }),
    ).not.toBeInTheDocument();

    await user.click(within(row!).getByRole("button", { name: /^restore$/i }));
    await user.click(within(row!).getByRole("button", { name: /^dismiss$/i }));
    expect(within(status).getByRole("button", { name: /^undo$/i })).toBeInTheDocument();
    navigationStub.pathname = "/";
    rerender(
      <PublicShell>
        <EventsPage />
      </PublicShell>,
    );
    expect(screen.queryByRole("button", { name: /^undo$/i })).not.toBeInTheDocument();
  });

  it("says nothing is on tonight and links to the next date with events", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-05-21T18:00:00.000Z"));
    fetchMock.mockResolvedValue({
      ok: true,
      json: async () => ({
        city: { slug: "chicago" },
        events: [
          {
            id: "event_weekend",
            title: "Weekend",
            startsAt: "2026-05-24T03:00:00.000Z",
            venue: { name: "Spybar", neighborhood: "River North" },
            artists: [],
            styles: ["house"],
            source: {
              title: "Listing",
              url: "https://example.com/weekend",
              lastVerifiedAt: "2026-05-15",
            },
          },
        ],
      }),
    });

    try {
      renderEvents();
      const feed = screen.getByRole("region", { name: /latest events/i });
      expect(await within(feed).findByText(/nothing on tonight/i)).toBeInTheDocument();
      expect(within(feed).getByRole("link", { name: /sat, may 23/i })).toHaveAttribute(
        "href",
        "/events#day-2026-05-23",
      );
      expect(
        within(feed).getByRole("heading", { name: /^sat, may 23$/i }),
      ).toHaveAttribute("id", "day-2026-05-23");
      expect(within(feed).getByRole("heading", { name: /^weekend$/i })).toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }
  });

  it("shows loading, empty, and error states for the event feed", async () => {
    fetchMock.mockReturnValue(new Promise(() => undefined));

    const { unmount } = renderEvents();

    const loading = screen.getByRole("status", {
      name: /loading chicago event feed/i,
    });
    expect(loading).toHaveAttribute("aria-busy", "true");
    expect(
      within(loading).getAllByRole("listitem", { hidden: true }).length,
    ).toBeGreaterThan(0);
    expect(
      within(loading).getAllByRole("listitem", { hidden: true }).every(
        (row) => (row.textContent ?? "").trim() === "",
      ),
    ).toBe(true);
    unmount();

    fetchMock.mockResolvedValueOnce({
      ok: true,
      json: async () => ({ city: { slug: "chicago" }, events: [] }),
    });

    const emptyView = renderEvents();
    expect(
      await screen.findByText(/no upcoming chicago events are verified yet/i),
    ).toBeInTheDocument();
    expect(screen.queryByText(/nothing on tonight/i)).not.toBeInTheDocument();
    emptyView.unmount();

    fetchMock.mockResolvedValueOnce({
      ok: false,
      json: async () => ({ error: "City not found" }),
    });

    renderEvents();
    expect(await screen.findByRole("alert")).toHaveTextContent(
      /event feed is unavailable/i,
    );
  });

  it("retries a failed event feed", async () => {
    const user = userEvent.setup({ delay: null });
    let eventCalls = 0;
    fetchMock.mockImplementation((url: string) => {
      if (url === "/api/catalog/events?city=chicago") {
        eventCalls += 1;
        if (eventCalls === 1) {
          return Promise.resolve({
            ok: false,
            json: async () => ({ error: "City not found" }),
          });
        }
        return Promise.resolve({
          ok: true,
          json: async () => ({
            events: [
              {
                id: "event_back",
                title: "Back Online",
                startsAt: "2026-05-24T03:00:00.000Z",
                venue: { name: "Spybar", neighborhood: "River North" },
                artists: [],
                styles: ["house"],
                source: {
                  title: "Listing",
                  url: "https://example.com/back",
                  lastVerifiedAt: "2026-05-15",
                },
              },
            ],
          }),
        });
      }
      return Promise.resolve({
        ok: true,
        json: async () => ({ artists: [], venues: [], artist: null }),
      });
    });

    renderEvents();
    const feed = screen.getByRole("region", { name: /latest events/i });
    expect(await within(feed).findByRole("alert")).toHaveTextContent(
      /event feed is unavailable/i,
    );
    await user.click(within(feed).getByRole("button", { name: /^retry$/i }));
    expect(
      await within(feed).findByRole("heading", { name: /back online/i }),
    ).toBeInTheDocument();
    expect(eventCalls).toBe(2);
  });

  it("links artists directly to /artists#artist-<slug> without carrying an active style filter", async () => {
    navigationStub.search = "style=hard";
    fetchMock.mockResolvedValue({
      ok: true,
      json: async () => ({
        city: { slug: "chicago" },
        events: [
          {
            id: "event_hard_crossover",
            title: "Warehouse Pressure",
            startsAt: "2026-05-23T03:00:00.000Z",
            venue: {
              name: "Podlasie Club",
              slug: "podlasie-club",
              neighborhood: "Avondale",
              capacity: 220,
            },
            artists: [{ name: "Posthuman", slug: "posthuman" }],
            styles: ["hard", "techno"],
            source: {
              title: "Resident Advisor event",
              url: "https://example.com/hard-crossover",
              lastVerifiedAt: "2026-05-15",
            },
          },
        ],
      }),
    });

    renderEvents();

    const feed = screen.getByRole("region", { name: /latest events/i });
    const artistLink = await within(feed).findByRole("link", {
      name: /^posthuman on artists$/i,
    });
    expect(artistLink).toHaveAttribute("href", "/artists#artist-posthuman");

    const venueLink = within(feed).getByRole("link", {
      name: /^podlasie club on venues$/i,
    });
    expect(venueLink).toHaveAttribute("href", "/venues#venue-podlasie-club");

    const nav = screen.getByRole("navigation", { name: /primary navigation/i });
    expect(within(nav).getByRole("link", { name: /artists/i })).toHaveAttribute(
      "href",
      "/artists?style=hard",
    );
  });
});

describe("Events time window", () => {
  // Thu, May 21 2026, 1:00 PM in Chicago.
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-05-21T18:00:00.000Z"));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  function catalogEvent(id: string, title: string, startsAt: string, styles: string[]) {
    return {
      id,
      title,
      startsAt,
      venue: { name: "smartbar", neighborhood: "Wrigleyville" },
      artists: [],
      styles,
      source: {
        title: "Listing",
        url: `https://example.com/${id}`,
        lastVerifiedAt: "2026-05-15",
      },
    };
  }

  function serveEvents(events: ReturnType<typeof catalogEvent>[]) {
    fetchMock.mockResolvedValue({
      ok: true,
      json: async () => ({ city: { slug: "chicago" }, events }),
    });
  }

  const thursdayTechno = catalogEvent(
    "event_thursday",
    "Thursday Techno",
    "2026-05-22T03:00:00.000Z",
    ["techno"],
  );
  const saturdayTechno = catalogEvent(
    "event_saturday_techno",
    "Saturday Techno",
    "2026-05-24T03:00:00.000Z",
    ["techno"],
  );
  const saturdayHouse = catalogEvent(
    "event_saturday_house",
    "Saturday House",
    "2026-05-24T02:00:00.000Z",
    ["house"],
  );
  const nextFridayTechno = catalogEvent(
    "event_next_friday",
    "Next Friday Techno",
    "2026-05-30T03:00:00.000Z",
    ["techno"],
  );

  it("offers all, tonight, weekend and next 7 days, starting on all", async () => {
    serveEvents([thursdayTechno, saturdayTechno]);

    renderEvents();

    const feed = screen.getByRole("region", { name: /latest events/i });
    const when = await within(feed).findByRole("radiogroup", { name: /^when$/i });
    expect(
      within(when).getAllByRole("radio").map((radio) => radio.closest("label")?.textContent),
    ).toEqual(["All", "Tonight", "Weekend", "Next 7 days"]);
    expect(within(when).getByRole("radio", { name: /^all$/i })).toBeChecked();
    expect(within(feed).getByRole("heading", { name: /^thursday techno$/i })).toBeInTheDocument();
    expect(within(feed).getByRole("heading", { name: /^saturday techno$/i })).toBeInTheDocument();
  });

  it("opens the window named in the url, composed with the style filter, grouped by day", async () => {
    navigationStub.search = "style=techno&when=weekend";
    serveEvents([thursdayTechno, saturdayTechno, saturdayHouse, nextFridayTechno]);

    renderEvents();

    const feed = screen.getByRole("region", { name: /latest events/i });
    expect(
      await within(feed).findByRole("heading", { name: /^saturday techno$/i }),
    ).toBeInTheDocument();
    expect(within(feed).getByRole("radio", { name: /^weekend$/i })).toBeChecked();
    expect(within(feed).getByRole("button", { name: /^techno$/i })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(within(feed).getByRole("heading", { name: /^sat, may 23$/i })).toBeInTheDocument();
    expect(within(feed).queryByRole("heading", { name: /^thursday techno$/i })).toBeNull();
    expect(within(feed).queryByRole("heading", { name: /^saturday house$/i })).toBeNull();
    expect(within(feed).queryByRole("heading", { name: /^next friday techno$/i })).toBeNull();
    expect(within(feed).queryByText(/nothing on tonight/i)).toBeNull();
  });

  it("falls back to all for an unknown window in the url", async () => {
    navigationStub.search = "when=someday";
    serveEvents([thursdayTechno, nextFridayTechno]);

    renderEvents();

    const feed = screen.getByRole("region", { name: /latest events/i });
    expect(
      await within(feed).findByRole("heading", { name: /^next friday techno$/i }),
    ).toBeInTheDocument();
    expect(within(feed).getByRole("heading", { name: /^thursday techno$/i })).toBeInTheDocument();
    expect(within(feed).getByRole("radio", { name: /^all$/i })).toBeChecked();
  });

  it("writes the window into the url and keeps the active style", async () => {
    const user = userEvent.setup({ delay: null });
    navigationStub.search = "style=techno";
    serveEvents([thursdayTechno, saturdayTechno]);

    renderEvents();

    const feed = screen.getByRole("region", { name: /latest events/i });
    await user.click(await within(feed).findByRole("radio", { name: /^tonight$/i }));

    expect(navigationStub.replace).toHaveBeenCalledWith(
      "/events?style=techno&when=tonight",
      { scroll: false },
    );
  });

  it("drops the window from the url for all and keeps it when the style changes", async () => {
    const user = userEvent.setup({ delay: null });
    navigationStub.search = "style=techno&when=week";
    serveEvents([thursdayTechno, saturdayHouse]);

    renderEvents();

    const feed = screen.getByRole("region", { name: /latest events/i });
    await user.click(await within(feed).findByRole("radio", { name: /^all$/i }));
    expect(navigationStub.replace).toHaveBeenLastCalledWith("/events?style=techno", {
      scroll: false,
    });

    await user.click(within(feed).getByRole("button", { name: /^house$/i }));
    expect(navigationStub.replace).toHaveBeenLastCalledWith(
      "/events?style=house&when=week",
      { scroll: false },
    );
  });

  it("says nothing matches the window and resets back to all upcoming events", async () => {
    const user = userEvent.setup({ delay: null });
    navigationStub.search = "style=techno&when=weekend";
    serveEvents([thursdayTechno, saturdayHouse, nextFridayTechno]);

    renderEvents();

    const feed = screen.getByRole("region", { name: /latest events/i });
    expect(
      await within(feed).findByText(/^no verified techno events this weekend\.$/i),
    ).toBeInTheDocument();
    expect(within(feed).queryAllByRole("listitem")).toHaveLength(0);

    await user.click(
      within(feed).getByRole("button", { name: /^show all upcoming events$/i }),
    );
    expect(navigationStub.replace).toHaveBeenCalledWith("/events?style=techno", {
      scroll: false,
    });
  });

  it("links an empty tonight to the next date with events, outside the window", async () => {
    navigationStub.search = "style=techno&when=tonight";
    serveEvents([saturdayHouse, nextFridayTechno]);

    renderEvents();

    const feed = screen.getByRole("region", { name: /latest events/i });
    expect(
      await within(feed).findByText(/^no verified techno events tonight\.$/i),
    ).toBeInTheDocument();
    expect(within(feed).getByRole("link", { name: /^next is fri, may 29$/i })).toHaveAttribute(
      "href",
      "/events?style=techno#day-2026-05-29",
    );
  });

  it("keeps the window when linking past an empty tonight to the next date", async () => {
    navigationStub.search = "when=week";
    serveEvents([saturdayHouse, nextFridayTechno]);

    renderEvents();

    const feed = screen.getByRole("region", { name: /latest events/i });
    expect(await within(feed).findByText(/nothing on tonight/i)).toBeInTheDocument();
    expect(within(feed).getByRole("link", { name: /^next is sat, may 23$/i })).toHaveAttribute(
      "href",
      "/events?when=week#day-2026-05-23",
    );
    expect(within(feed).queryByRole("heading", { name: /^next friday techno$/i })).toBeNull();
  });
});

describe("Events quick search", () => {
  // Thu, May 21 2026, 1:00 PM in Chicago.
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-05-21T18:00:00.000Z"));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  const sampleEvents = [
    {
      id: "event_thursday",
      title: "Family Matters",
      startsAt: "2026-05-22T03:00:00.000Z",
      venue: { name: "smartbar", neighborhood: "Wrigleyville" },
      artists: [{ name: "Posthuman" }, { name: "Derrick Carter" }],
      styles: ["techno"],
      source: {
        title: "Listing",
        url: "https://example.com/family",
        lastVerifiedAt: "2026-05-15",
      },
    },
    {
      id: "event_saturday_house",
      title: "Deep Groove Session",
      startsAt: "2026-05-24T02:00:00.000Z",
      venue: { name: "Podlasie Club", neighborhood: "Avondale" },
      artists: [{ name: "Bunker Signal" }],
      styles: ["house"],
      source: {
        title: "Listing",
        url: "https://example.com/groove",
        lastVerifiedAt: "2026-05-15",
      },
    },
    {
      id: "event_saturday_techno",
      title: "Control Room",
      startsAt: "2026-05-24T04:00:00.000Z",
      venue: { name: "Spybar", neighborhood: "River North" },
      artists: [{ name: "Late Shift" }],
      styles: ["techno"],
      source: {
        title: "Listing",
        url: "https://example.com/control",
        lastVerifiedAt: "2026-05-15",
      },
    },
  ];

  function serveSampleEvents(events = sampleEvents) {
    fetchMock.mockResolvedValue({
      ok: true,
      json: async () => ({ city: { slug: "chicago" }, events }),
    });
  }

  it("filters events case-insensitively by title, artist, venue, and neighborhood without extra fetches", async () => {
    const user = userEvent.setup({ delay: null });
    serveSampleEvents();

    renderEvents();

    const feed = screen.getByRole("region", { name: /latest events/i });
    await within(feed).findByRole("heading", { name: /^family matters$/i });
    const fetchesAfterLoad = fetchMock.mock.calls.length;

    const search = within(feed).getByLabelText(/filter events/i);

    // Match by title (mixed case)
    await user.type(search, "GROOVE");
    expect(within(feed).getByRole("heading", { name: /^deep groove session$/i })).toBeInTheDocument();
    expect(within(feed).queryByRole("heading", { name: /^family matters$/i })).toBeNull();
    expect(within(feed).queryByRole("heading", { name: /^control room$/i })).toBeNull();

    // Match by artist name
    await user.clear(search);
    await user.type(search, "derrick carter");
    expect(within(feed).getByRole("heading", { name: /^family matters$/i })).toBeInTheDocument();
    expect(within(feed).queryByRole("heading", { name: /^deep groove session$/i })).toBeNull();

    // Match by venue name
    await user.clear(search);
    await user.type(search, "SPYBAR");
    expect(within(feed).getByRole("heading", { name: /^control room$/i })).toBeInTheDocument();
    expect(within(feed).queryByRole("heading", { name: /^family matters$/i })).toBeNull();

    // Match by neighborhood
    await user.clear(search);
    await user.type(search, "avondale");
    expect(within(feed).getByRole("heading", { name: /^deep groove session$/i })).toBeInTheDocument();
    expect(within(feed).queryByRole("heading", { name: /^control room$/i })).toBeNull();

    expect(fetchMock).toHaveBeenCalledTimes(fetchesAfterLoad);
  });

  it("composes quick search with active style and time-window filters", async () => {
    const user = userEvent.setup({ delay: null });
    navigationStub.search = "style=techno&when=weekend";
    serveSampleEvents();

    renderEvents();

    const feed = screen.getByRole("region", { name: /latest events/i });
    await within(feed).findByRole("heading", { name: /^control room$/i });

    const search = within(feed).getByLabelText(/filter events/i);
    await user.type(search, "river north");

    expect(within(feed).getByRole("heading", { name: /^control room$/i })).toBeInTheDocument();
    expect(within(feed).queryByRole("heading", { name: /^family matters$/i })).toBeNull();
    expect(within(feed).queryByRole("heading", { name: /^deep groove session$/i })).toBeNull();
    expect(within(feed).queryByText(/nothing on tonight/i)).toBeNull();
  });

  it("clears via the Clear button with focus return and via Escape", async () => {
    const user = userEvent.setup({ delay: null });
    serveSampleEvents();

    renderEvents();

    const feed = screen.getByRole("region", { name: /latest events/i });
    await within(feed).findByRole("heading", { name: /^family matters$/i });

    const search = within(feed).getByLabelText(/filter events/i);
    expect(within(feed).queryByRole("button", { name: /^clear$/i })).toBeNull();

    await user.type(search, "spybar");
    expect(within(feed).queryByRole("heading", { name: /^family matters$/i })).toBeNull();

    const clearButton = within(feed).getByRole("button", { name: /^clear$/i });
    expect(clearButton.className).toContain("min-h-9");
    expect(clearButton.className).toContain("pointer-coarse:min-h-11");

    await user.click(clearButton);
    expect(search).toHaveValue("");
    expect(search).toHaveFocus();
    expect(within(feed).queryByRole("button", { name: /^clear$/i })).toBeNull();
    expect(within(feed).getByRole("heading", { name: /^family matters$/i })).toBeInTheDocument();

    await user.type(search, "avondale");
    expect(within(feed).queryByRole("heading", { name: /^family matters$/i })).toBeNull();

    await user.keyboard("{Escape}");
    expect(search).toHaveValue("");
    expect(search).toHaveFocus();
    expect(within(feed).getByRole("heading", { name: /^family matters$/i })).toBeInTheDocument();
  });

  it("shows a query empty state naming the active window and clears with focus return", async () => {
    const user = userEvent.setup({ delay: null });
    navigationStub.search = "when=weekend";
    serveSampleEvents();

    renderEvents();

    const feed = screen.getByRole("region", { name: /latest events/i });
    await within(feed).findByRole("heading", { name: /^deep groove session$/i });

    const search = within(feed).getByLabelText(/filter events/i);
    await user.type(search, "pilsen");

    expect(
      within(feed).getByText(/no matches for "pilsen" this weekend\./i),
    ).toBeInTheDocument();
    expect(within(feed).queryAllByRole("listitem")).toHaveLength(0);
    expect(
      within(feed).queryByRole("button", { name: /^show all upcoming events$/i }),
    ).toBeNull();

    await user.click(within(feed).getByRole("button", { name: /^clear filter$/i }));
    expect(search).toHaveValue("");
    expect(search).toHaveFocus();
    expect(within(feed).getByRole("heading", { name: /^deep groove session$/i })).toBeInTheDocument();
  });

  it("reports zero matches without a window suffix when All is active", async () => {
    const user = userEvent.setup({ delay: null });
    serveSampleEvents();

    renderEvents();

    const feed = screen.getByRole("region", { name: /latest events/i });
    await within(feed).findByRole("heading", { name: /^family matters$/i });

    const search = within(feed).getByLabelText(/filter events/i);
    await user.type(search, "pilsen");

    expect(
      within(feed).getByText(/^no matches for "pilsen"\.$/i),
    ).toBeInTheDocument();
    expect(
      within(feed).getByRole("button", { name: /^clear filter$/i }),
    ).toBeInTheDocument();
  });

  it("does not stack query and time-window empty states when the window is already empty", async () => {
    const user = userEvent.setup({ delay: null });
    navigationStub.search = "style=house&when=tonight";
    serveSampleEvents();

    const firstRender = renderEvents();

    const tonightFeed = screen.getByRole("region", { name: /latest events/i });
    expect(
      await within(tonightFeed).findByText(/^no verified house events tonight\.$/i),
    ).toBeInTheDocument();

    await user.type(within(tonightFeed).getByLabelText(/filter events/i), "pilsen");

    expect(
      within(tonightFeed).getByText(/^no verified house events tonight\.$/i),
    ).toBeInTheDocument();
    expect(within(tonightFeed).queryByText(/no .*matches for/i)).toBeNull();
    expect(within(tonightFeed).queryByRole("button", { name: /^clear filter$/i })).toBeNull();
    firstRender.unmount();

    navigationStub.search = "style=melodic&when=weekend";
    serveSampleEvents([
      {
        ...sampleEvents[0],
        styles: ["melodic"],
      },
    ]);

    renderEvents();

    const weekendFeed = screen.getByRole("region", { name: /latest events/i });
    expect(
      await within(weekendFeed).findByText(/^no verified melodic events this weekend\.$/i),
    ).toBeInTheDocument();

    await user.type(within(weekendFeed).getByLabelText(/filter events/i), "pilsen");

    expect(
      within(weekendFeed).getByText(/^no verified melodic events this weekend\.$/i),
    ).toBeInTheDocument();
    expect(
      within(weekendFeed).getByRole("button", { name: /^show all upcoming events$/i }),
    ).toBeInTheDocument();
    expect(within(weekendFeed).queryByText(/no .*matches for/i)).toBeNull();
    expect(within(weekendFeed).queryByRole("button", { name: /^clear filter$/i })).toBeNull();
  });

  it("treats a whitespace-only query as unfiltered while allowing Clear", async () => {
    const user = userEvent.setup({ delay: null });
    serveSampleEvents();

    renderEvents();

    const feed = screen.getByRole("region", { name: /latest events/i });
    await within(feed).findByRole("heading", { name: /^family matters$/i });

    const search = within(feed).getByLabelText(/filter events/i);
    await user.type(search, "   ");

    expect(within(feed).getByRole("heading", { name: /^family matters$/i })).toBeInTheDocument();
    expect(within(feed).getByRole("heading", { name: /^deep groove session$/i })).toBeInTheDocument();
    expect(within(feed).getByRole("button", { name: /^clear$/i })).toBeInTheDocument();
  });
});
