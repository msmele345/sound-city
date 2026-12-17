import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import SavedPage from "@/app/(public)/saved/page";
import { navigationStub } from "@/test/navigation-stub";

import { PublicShell } from "./public-shell";

const storageKey = "sound-city.local-profile.v1";

const fetchMock = vi.fn();
const originalClipboardDescriptor = Object.getOwnPropertyDescriptor(
  navigator,
  "clipboard",
);

beforeEach(() => {
  fetchMock.mockReset();
  global.fetch = fetchMock;
  window.localStorage.clear();
  navigationStub.pathname = "/saved";
});

afterEach(() => {
  if (originalClipboardDescriptor) {
    Object.defineProperty(navigator, "clipboard", originalClipboardDescriptor);
  } else {
    Reflect.deleteProperty(navigator, "clipboard");
  }
});

describe("Saved route", () => {
  it("shows Saved in the nav with a live count", async () => {
    const user = userEvent.setup({ delay: null });
    window.localStorage.setItem(
      storageKey,
      JSON.stringify({
        actions: {
          savedEventIds: ["event_future", "event_past"],
          dismissedEventIds: [],
          attendedEventIds: [],
          savedSnapshots: [
            {
              id: "event_past",
              title: "Old Night",
              startsAt: "2020-01-01T03:00:00.000Z",
              venueName: "Spybar",
              neighborhood: "River West",
              sourceUrl: "https://example.com/old",
            },
            {
              id: "event_future",
              title: "Lemtom",
              startsAt: "2030-05-24T03:00:00.000Z",
              venueName: "smartbar",
              neighborhood: "Wrigleyville",
              sourceUrl: "https://example.com/lemtom",
            },
          ],
        },
      }),
    );
    fetchMock.mockResolvedValue({
      ok: true,
      json: async () => ({ events: [] }),
    });

    render(
      <PublicShell>
        <SavedPage />
      </PublicShell>,
    );

    const nav = screen.getByRole("navigation", { name: /primary navigation/i });
    const savedLink = within(nav).getByRole("link", { name: /saved/i });
    expect(savedLink).toHaveAttribute("href", "/saved");
    expect(savedLink).toHaveAttribute("aria-current", "page");
    expect(savedLink).toHaveTextContent("02");

    const row = (
      await screen.findByRole("heading", { name: /^lemtom$/i })
    ).closest("li");
    await user.click(within(row!).getByRole("button", { name: /^saved$/i }));

    expect(savedLink).toHaveTextContent("01");
  });

  it("does not call an id-only save unavailable before the feed has loaded", async () => {
    window.localStorage.setItem(
      storageKey,
      JSON.stringify({
        actions: {
          savedEventIds: ["event_may_2026"],
          dismissedEventIds: [],
          attendedEventIds: [],
        },
      }),
    );
    fetchMock.mockImplementation(() => new Promise(() => {}));

    render(
      <PublicShell>
        <SavedPage />
      </PublicShell>,
    );

    const nav = screen.getByRole("navigation", { name: /primary navigation/i });
    const savedLink = within(nav).getByRole("link", { name: /saved/i });
    expect(await within(savedLink).findByText("01")).toBeInTheDocument();
    const saved = screen.getByRole("region", { name: /^saved$/i });
    expect(
      within(saved).queryByRole("heading", { name: /event details unavailable/i }),
    ).not.toBeInTheDocument();
    expect(within(saved).queryByText(/nothing saved yet/i)).not.toBeInTheDocument();
  });

  it("shows an id-only save that is not in the feed and removes it", async () => {
    const user = userEvent.setup({ delay: null });
    window.localStorage.setItem(
      storageKey,
      JSON.stringify({
        actions: {
          savedEventIds: ["event_may_2026"],
          dismissedEventIds: [],
          attendedEventIds: [],
        },
      }),
    );
    fetchMock.mockResolvedValue({
      ok: true,
      json: async () => ({ events: [] }),
    });

    render(
      <PublicShell>
        <SavedPage />
      </PublicShell>,
    );

    const nav = screen.getByRole("navigation", { name: /primary navigation/i });
    const savedLink = within(nav).getByRole("link", { name: /saved/i });
    expect(savedLink).toHaveTextContent("01");

    const saved = await screen.findByRole("region", { name: /^saved$/i });
    expect(
      await within(saved).findByRole("heading", { name: /event details unavailable/i }),
    ).toBeInTheDocument();
    expect(within(saved).queryByText(/nothing saved yet/i)).not.toBeInTheDocument();
    const remove = within(saved).getByRole("button", { name: /^remove$/i });
    expect(remove.className).toContain("font-mono");
    expect(remove.className).toContain("uppercase");
    expect(remove.className).toContain("border");

    await user.click(remove);

    expect(savedLink).toHaveTextContent("00");
    expect(
      within(saved).queryByRole("heading", { name: /event details unavailable/i }),
    ).not.toBeInTheDocument();
    expect(within(saved).getByText(/nothing saved yet/i)).toBeInTheDocument();
    expect(
      JSON.parse(window.localStorage.getItem(storageKey) ?? "{}").actions.savedEventIds,
    ).not.toContain("event_may_2026");
  });

  it("points each empty list back to For You", async () => {
    fetchMock.mockResolvedValue({
      ok: true,
      json: async () => ({ events: [] }),
    });

    render(
      <PublicShell>
        <SavedPage />
      </PublicShell>,
    );

    const saved = await screen.findByRole("region", { name: /^saved$/i });
    expect(within(saved).getByText(/nothing saved yet/i)).toBeInTheDocument();
    expect(within(saved).getByText(/nothing marked attended/i)).toBeInTheDocument();
    expect(within(saved).getByText(/nothing dismissed/i)).toBeInTheDocument();
    const links = within(saved).getAllByRole("link", { name: /^for you$/i });
    expect(links).toHaveLength(3);
    for (const link of links) {
      expect(link).toHaveAttribute("href", "/");
    }
  });

  it("splits saved events around the six-hour grace period", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-06-15T12:00:00.000Z"));
    const snapshot = {
      venueName: "Spybar",
      neighborhood: "River North",
      sourceUrl: "https://example.com/grace",
    };
    window.localStorage.setItem(
      storageKey,
      JSON.stringify({
        actions: {
          savedEventIds: ["event_inside", "event_cutoff", "event_outside"],
          dismissedEventIds: [],
          attendedEventIds: [],
          savedSnapshots: [
            {
              ...snapshot,
              id: "event_outside",
              title: "Outside Grace",
              startsAt: "2026-06-15T05:00:00.000Z",
            },
            {
              ...snapshot,
              id: "event_cutoff",
              title: "At Cutoff",
              startsAt: "2026-06-15T06:00:00.000Z",
            },
            {
              ...snapshot,
              id: "event_inside",
              title: "Inside Grace",
              startsAt: "2026-06-15T07:00:00.000Z",
            },
          ],
        },
      }),
    );
    fetchMock.mockResolvedValue({
      ok: true,
      json: async () => ({ events: [] }),
    });

    try {
      render(
        <PublicShell>
          <SavedPage />
        </PublicShell>,
      );

      const saved = await screen.findByRole("region", { name: /^saved$/i });
      const inside = await within(saved).findByRole("heading", { name: /inside grace/i });
      const past = within(saved).getByRole("heading", { name: /^past$/i });
      const outside = within(saved).getByRole("heading", { name: /outside grace/i });
      const cutoff = within(saved).getByRole("heading", { name: /at cutoff/i });

      expect(
        inside.compareDocumentPosition(past) & Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy();
      expect(
        past.compareDocumentPosition(outside) & Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy();
      expect(
        outside.compareDocumentPosition(cutoff) & Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy();
    } finally {
      vi.useRealTimers();
    }
  });

  it("shows a saved event that is also attended as pressed", async () => {
    window.localStorage.setItem(
      storageKey,
      JSON.stringify({
        actions: {
          savedEventIds: ["event_past", "event_future"],
          dismissedEventIds: [],
          attendedEventIds: ["event_past"],
          savedSnapshots: [
            {
              id: "event_past",
              title: "Old Night",
              startsAt: "2020-01-01T03:00:00.000Z",
              venueName: "Spybar",
              neighborhood: "River West",
              sourceUrl: "https://example.com/old",
            },
            {
              id: "event_future",
              title: "Lemtom",
              startsAt: "2030-05-24T03:00:00.000Z",
              venueName: "smartbar",
              neighborhood: "Wrigleyville",
              sourceUrl: "https://example.com/lemtom",
            },
          ],
          attendedSnapshots: [
            {
              id: "event_past",
              title: "Old Night",
              startsAt: "2020-01-01T03:00:00.000Z",
              venueName: "Spybar",
              neighborhood: "River West",
              sourceUrl: "https://example.com/old",
            },
          ],
        },
      }),
    );
    fetchMock.mockResolvedValue({
      ok: true,
      json: async () => ({ events: [] }),
    });

    render(
      <PublicShell>
        <SavedPage />
      </PublicShell>,
    );

    const saved = await screen.findByRole("region", { name: /^saved$/i });
    const pastHeading = await within(saved).findByRole("heading", { name: /^past$/i });
    const pastList = pastHeading.nextElementSibling;
    expect(pastList).not.toBeNull();
    expect(
      within(pastList as HTMLElement).getByRole("button", { name: /^attended$/i }),
    ).toHaveAttribute("aria-pressed", "true");
    const upcoming = within(saved).getByRole("heading", { name: /^lemtom$/i }).closest("li");
    expect(upcoming).not.toBeNull();
    expect(
      within(upcoming!).getByRole("button", { name: /^attended$/i }),
    ).toHaveAttribute("aria-pressed", "false");
  });

  it("marks an upcoming saved event attended, clears it from Saved, and announces it", async () => {
    const user = userEvent.setup({ delay: null });
    window.localStorage.setItem(
      storageKey,
      JSON.stringify({
        actions: {
          savedEventIds: ["event_future"],
          dismissedEventIds: [],
          attendedEventIds: [],
          savedSnapshots: [
            {
              id: "event_future",
              title: "Lemtom",
              startsAt: "2030-05-24T03:00:00.000Z",
              venueName: "smartbar",
              neighborhood: "Wrigleyville",
              sourceUrl: "https://example.com/lemtom",
            },
          ],
        },
      }),
    );
    fetchMock.mockResolvedValue({
      ok: true,
      json: async () => ({ events: [] }),
    });

    render(
      <PublicShell>
        <SavedPage />
      </PublicShell>,
    );

    const saved = await screen.findByRole("region", { name: /^saved$/i });
    const upcoming = (
      await within(saved).findByRole("heading", { name: /^lemtom$/i })
    ).closest("li");
    expect(upcoming).not.toBeNull();
    const attend = within(upcoming!).getByRole("button", { name: /^attended$/i });
    expect(attend).toHaveAttribute("aria-pressed", "false");

    await user.click(attend);

    expect(screen.getByRole("status")).toHaveTextContent("Attended Lemtom at smartbar");
    const nav = screen.getByRole("navigation", { name: /primary navigation/i });
    expect(within(nav).getByRole("link", { name: /saved/i })).toHaveTextContent("00");
    expect(within(saved).getByText(/nothing saved yet/i)).toBeInTheDocument();
    const attendedEvent = within(saved).getByRole("heading", { name: /^lemtom$/i });
    expect(
      within(saved)
        .getByRole("heading", { name: /^attended$/i })
        .compareDocumentPosition(attendedEvent) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(
      within(attendedEvent.closest("li")!).getByRole("button", { name: /^attended$/i }),
    ).toHaveAttribute("aria-pressed", "true");
  });

  it("marks a past saved event attended and announces it once", async () => {
    const user = userEvent.setup({ delay: null });
    window.localStorage.setItem(
      storageKey,
      JSON.stringify({
        actions: {
          savedEventIds: ["event_future", "event_past"],
          dismissedEventIds: [],
          attendedEventIds: [],
          savedSnapshots: [
            {
              id: "event_past",
              title: "Old Night",
              startsAt: "2020-01-01T03:00:00.000Z",
              venueName: "Spybar",
              neighborhood: "River West",
              sourceUrl: "https://example.com/old",
            },
            {
              id: "event_future",
              title: "Lemtom",
              startsAt: "2030-05-24T03:00:00.000Z",
              venueName: "smartbar",
              neighborhood: "Wrigleyville",
              sourceUrl: "https://example.com/lemtom",
            },
          ],
        },
      }),
    );
    fetchMock.mockResolvedValue({
      ok: true,
      json: async () => ({ events: [] }),
    });

    render(
      <PublicShell>
        <SavedPage />
      </PublicShell>,
    );

    const saved = await screen.findByRole("region", { name: /^saved$/i });
    const upcoming = (
      await within(saved).findByRole("heading", { name: /^lemtom$/i })
    ).closest("li");
    const pastEvent = within(saved).getByRole("heading", { name: /old night/i });
    const pastRow = pastEvent.closest("li");
    expect(upcoming).not.toBeNull();
    expect(pastRow).not.toBeNull();
    expect(within(pastRow!).getByRole("button", { name: /^saved$/i })).toBeInTheDocument();

    await user.click(within(pastRow!).getByRole("button", { name: /^attended$/i }));

    const status = screen.getByRole("status");
    expect(status).toHaveTextContent("Attended Old Night at Spybar");
    expect(screen.getAllByRole("status")).toHaveLength(1);
    const nav = screen.getByRole("navigation", { name: /primary navigation/i });
    expect(nav.querySelector("[aria-live]")).toBeNull();

    const attendedHeading = within(saved).getByRole("heading", { name: /^attended$/i });
    const attendedEvent = within(saved).getByRole("heading", { name: /old night/i });
    expect(
      attendedHeading.compareDocumentPosition(attendedEvent) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(
      within(attendedEvent.closest("li")!).getByRole("button", { name: /^attended$/i }),
    ).toHaveAttribute("aria-pressed", "true");
    expect(within(saved).queryByRole("heading", { name: /^past$/i })).not.toBeInTheDocument();
    expect(within(saved).getByRole("heading", { name: /^lemtom$/i })).toBeInTheDocument();
  });

  it("orders saved events by start time when the strings would not", async () => {
    window.localStorage.setItem(
      storageKey,
      JSON.stringify({
        actions: {
          savedEventIds: ["event_later", "event_earlier"],
          dismissedEventIds: [],
          attendedEventIds: [],
          savedSnapshots: [
            {
              id: "event_later",
              title: "Later By Clock",
              startsAt: "2026-11-21T23:00:00-06:00",
              venueName: "Spybar",
              neighborhood: "River North",
              sourceUrl: "https://example.com/later",
            },
            {
              id: "event_earlier",
              title: "Earlier By Clock",
              startsAt: "2026-11-22T04:00:00.000Z",
              venueName: "smartbar",
              neighborhood: "Wrigleyville",
              sourceUrl: "https://example.com/earlier",
            },
          ],
        },
      }),
    );
    fetchMock.mockResolvedValue({
      ok: true,
      json: async () => ({ events: [] }),
    });

    render(
      <PublicShell>
        <SavedPage />
      </PublicShell>,
    );

    const saved = await screen.findByRole("region", { name: /^saved$/i });
    const earlier = await within(saved).findByRole("heading", { name: /earlier by clock/i });
    const later = within(saved).getByRole("heading", { name: /later by clock/i });
    expect(
      earlier.compareDocumentPosition(later) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it("lists saved events from snapshots after they leave the catalog and groups past events", async () => {
    const user = userEvent.setup({ delay: null });
    window.localStorage.setItem(
      storageKey,
      JSON.stringify({
        actions: {
          savedEventIds: ["event_future", "event_past"],
          dismissedEventIds: [],
          attendedEventIds: [],
          savedSnapshots: [
            {
              id: "event_past",
              title: "Old Night",
              startsAt: "2020-01-01T03:00:00.000Z",
              venueName: "Spybar",
              neighborhood: "River West",
              sourceUrl: "https://example.com/old",
            },
            {
              id: "event_future",
              title: "Lemtom",
              startsAt: "2030-05-24T03:00:00.000Z",
              venueName: "smartbar",
              neighborhood: "Wrigleyville",
              sourceUrl: "https://example.com/lemtom",
            },
          ],
        },
      }),
    );
    fetchMock.mockResolvedValue({
      ok: true,
      json: async () => ({ events: [] }),
    });

    render(
      <PublicShell>
        <SavedPage />
      </PublicShell>,
    );

    const saved = await screen.findByRole("region", { name: /^saved$/i });
    const upcoming = within(saved).getByRole("heading", { name: /^lemtom$/i });
    const pastHeading = within(saved).getByRole("heading", { name: /^past$/i });
    const pastEvent = within(saved).getByRole("heading", { name: /old night/i });
    expect(
      upcoming.compareDocumentPosition(pastHeading) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(
      pastHeading.compareDocumentPosition(pastEvent) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(within(saved).getByText(/smartbar/i)).toBeInTheDocument();
    expect(within(saved).getByText(/wrigleyville/i)).toBeInTheDocument();
    expect(within(saved).getByRole("link", { name: /^lemtom$/i })).toHaveAttribute(
      "href",
      "https://example.com/lemtom",
    );
    expect(within(saved).getByRole("link", { name: /^lemtom$/i })).toHaveAttribute(
      "target",
      "_blank",
    );
    expect(within(saved).getByRole("link", { name: /old night/i })).toHaveAttribute(
      "href",
      "https://example.com/old",
    );

    const upcomingRow = upcoming.closest("li");
    expect(upcomingRow).not.toBeNull();
    await user.click(within(upcomingRow!).getByRole("button", { name: /^saved$/i }));
    expect(
      within(saved).queryByRole("heading", { name: /^lemtom$/i }),
    ).not.toBeInTheDocument();
    expect(within(saved).getByRole("heading", { name: /old night/i })).toBeInTheDocument();
  });

  it("lists attended events from snapshots and upcoming dismissed events from the catalog", async () => {
    const user = userEvent.setup({ delay: null });
    window.localStorage.setItem(
      storageKey,
      JSON.stringify({
        actions: {
          savedEventIds: [],
          dismissedEventIds: ["event_dismissed", "event_gone", "event_past_dismissed"],
          attendedEventIds: ["event_attended"],
          attendedSnapshots: [
            {
              id: "event_attended",
              title: "Attended Night",
              startsAt: "2020-06-01T03:00:00.000Z",
              venueName: "Spybar",
              neighborhood: "River West",
              sourceUrl: "https://example.com/attended",
            },
          ],
        },
      }),
    );
    fetchMock.mockResolvedValue({
      ok: true,
      json: async () => ({
        events: [
          {
            id: "event_dismissed",
            title: "Dismissed Night",
            startsAt: "2030-05-24T03:00:00.000Z",
            venue: { name: "smartbar", neighborhood: "Wrigleyville", capacity: 400 },
            artists: [{ name: "Lemtom" }],
            styles: ["house"],
            source: {
              title: "Listing",
              url: "https://example.com/dismissed",
              lastVerifiedAt: "2026-05-15",
            },
          },
          {
            id: "event_past_dismissed",
            title: "Already Over",
            startsAt: "2020-01-01T03:00:00.000Z",
            venue: { name: "Spybar", neighborhood: "River West", capacity: 200 },
            artists: [],
            styles: ["techno"],
            source: {
              title: "Listing",
              url: "https://example.com/past",
              lastVerifiedAt: "2026-05-15",
            },
          },
        ],
      }),
    });

    render(
      <PublicShell>
        <SavedPage />
      </PublicShell>,
    );

    const saved = await screen.findByRole("region", { name: /^saved$/i });
    const attended = within(saved).getByRole("heading", { name: /^attended$/i });
    const attendedEvent = within(saved).getByRole("heading", { name: /attended night/i });
    expect(
      attended.compareDocumentPosition(attendedEvent) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(within(saved).getByRole("link", { name: /attended night/i })).toHaveAttribute(
      "href",
      "https://example.com/attended",
    );
    const attendedRow = attendedEvent.closest("li");
    expect(attendedRow).not.toBeNull();
    expect(
      within(attendedRow!).getByRole("button", { name: /^attended$/i }),
    ).toHaveAttribute("aria-pressed", "true");

    const dismissed = within(saved).getByRole("heading", { name: /^dismissed$/i });
    const dismissedEvent = await within(saved).findByRole("heading", {
      name: /dismissed night/i,
    });
    expect(
      dismissed.compareDocumentPosition(dismissedEvent) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(
      within(saved).queryByRole("heading", { name: /already over/i }),
    ).not.toBeInTheDocument();
    expect(within(saved).queryByText(/event_gone/i)).not.toBeInTheDocument();
    const dismissedRow = dismissedEvent.closest("li");
    expect(dismissedRow).not.toBeNull();
    await user.click(within(dismissedRow!).getByRole("button", { name: /^restore$/i }));
    expect(
      within(saved).queryByRole("heading", { name: /dismissed night/i }),
    ).not.toBeInTheDocument();
  });

  it("shows Copy shortlist only when at least one upcoming saved event snapshot exists", async () => {
    fetchMock.mockResolvedValue({
      ok: true,
      json: async () => ({ events: [] }),
    });

    // Empty saved list
    const emptyRender = render(
      <PublicShell>
        <SavedPage />
      </PublicShell>,
    );
    const emptySaved = await screen.findByRole("region", { name: /^saved$/i });
    expect(
      within(emptySaved).queryByRole("button", { name: /^copy shortlist$/i }),
    ).not.toBeInTheDocument();
    emptyRender.unmount();

    // Only past saved events + id-only unavailable save
    window.localStorage.setItem(
      storageKey,
      JSON.stringify({
        actions: {
          savedEventIds: ["event_past", "event_id_only"],
          dismissedEventIds: [],
          attendedEventIds: [],
          savedSnapshots: [
            {
              id: "event_past",
              title: "Old Night",
              startsAt: "2020-01-01T03:00:00.000Z",
              venueName: "Spybar",
              neighborhood: "River West",
              sourceUrl: "https://example.com/old",
            },
          ],
        },
      }),
    );
    const pastOnlyRender = render(
      <PublicShell>
        <SavedPage />
      </PublicShell>,
    );
    const pastOnlySaved = await screen.findByRole("region", { name: /^saved$/i });
    expect(
      await within(pastOnlySaved).findByRole("heading", { name: /old night/i }),
    ).toBeInTheDocument();
    expect(
      within(pastOnlySaved).queryByRole("button", { name: /^copy shortlist$/i }),
    ).not.toBeInTheDocument();
    pastOnlyRender.unmount();

    // Upcoming saved event snapshot present
    window.localStorage.setItem(
      storageKey,
      JSON.stringify({
        actions: {
          savedEventIds: ["event_future"],
          dismissedEventIds: [],
          attendedEventIds: [],
          savedSnapshots: [
            {
              id: "event_future",
              title: "Lemtom",
              startsAt: "2030-05-24T03:00:00.000Z",
              venueName: "smartbar",
              neighborhood: "Wrigleyville",
              sourceUrl: "https://example.com/lemtom",
            },
          ],
        },
      }),
    );
    render(
      <PublicShell>
        <SavedPage />
      </PublicShell>,
    );
    const withUpcoming = await screen.findByRole("region", { name: /^saved$/i });
    const copyButton = await within(withUpcoming).findByRole("button", {
      name: /^copy shortlist$/i,
    });
    expect(copyButton).toBeInTheDocument();
    expect(copyButton.className).toContain("min-h-9");
    expect(copyButton.className).toContain("pointer-coarse:min-h-11");
    expect(copyButton.className).toContain("font-mono");
    expect(copyButton.className).toContain("border");
  });

  it("copies upcoming saved events in Chicago time and announces plural and singular confirmations", async () => {
    const user = userEvent.setup({ delay: null });
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText },
    });

    window.localStorage.setItem(
      storageKey,
      JSON.stringify({
        actions: {
          savedEventIds: ["event_later", "event_earlier", "event_past"],
          dismissedEventIds: [],
          attendedEventIds: [],
          savedSnapshots: [
            {
              id: "event_past",
              title: "Old Night",
              startsAt: "2020-01-01T03:00:00.000Z",
              venueName: "Spybar",
              neighborhood: "River West",
              sourceUrl: "https://example.com/old",
            },
            {
              id: "event_later",
              title: "Later Night",
              startsAt: "2030-05-25T04:00:00.000Z",
              venueName: "Podlasie",
              neighborhood: "Avondale",
              sourceUrl: "",
            },
            {
              id: "event_earlier",
              title: "Lemtom",
              startsAt: "2030-05-24T03:00:00.000Z",
              venueName: "smartbar",
              neighborhood: "Wrigleyville",
              sourceUrl: "https://example.com/lemtom",
            },
          ],
        },
      }),
    );
    fetchMock.mockResolvedValue({
      ok: true,
      json: async () => ({ events: [] }),
    });

    render(
      <PublicShell>
        <SavedPage />
      </PublicShell>,
    );

    const saved = await screen.findByRole("region", { name: /^saved$/i });
    await user.click(
      await within(saved).findByRole("button", { name: /^copy shortlist$/i }),
    );

    expect(writeText).toHaveBeenCalledTimes(1);
    expect(writeText).toHaveBeenCalledWith(
      [
        "Thu May 23 · 10:00 PM — Lemtom @ smartbar (https://example.com/lemtom)",
        "Fri May 24 · 11:00 PM — Later Night @ Podlasie",
      ].join("\n"),
    );
    expect(screen.getByRole("status")).toHaveTextContent(
      "Copied 2 saved events to clipboard",
    );
    expect(screen.getAllByRole("status")).toHaveLength(1);

    // Unsave one upcoming event so 1 remains, then copy again for singular wording.
    const laterRow = within(saved)
      .getByRole("heading", { name: /^later night$/i })
      .closest("li");
    expect(laterRow).not.toBeNull();
    await user.click(within(laterRow!).getByRole("button", { name: /^saved$/i }));

    await user.click(
      within(saved).getByRole("button", { name: /^copy shortlist$/i }),
    );

    expect(writeText).toHaveBeenCalledTimes(2);
    expect(writeText).toHaveBeenLastCalledWith(
      "Thu May 23 · 10:00 PM — Lemtom @ smartbar (https://example.com/lemtom)",
    );
    expect(screen.getByRole("status")).toHaveTextContent(
      "Copied 1 saved event to clipboard",
    );
  });

  it("announces a fallback message when clipboard access is unavailable or rejected", async () => {
    const user = userEvent.setup({ delay: null });
    window.localStorage.setItem(
      storageKey,
      JSON.stringify({
        actions: {
          savedEventIds: ["event_future"],
          dismissedEventIds: [],
          attendedEventIds: [],
          savedSnapshots: [
            {
              id: "event_future",
              title: "Lemtom",
              startsAt: "2030-05-24T03:00:00.000Z",
              venueName: "smartbar",
              neighborhood: "Wrigleyville",
              sourceUrl: "https://example.com/lemtom",
            },
          ],
        },
      }),
    );
    fetchMock.mockResolvedValue({
      ok: true,
      json: async () => ({ events: [] }),
    });

    // Clipboard unavailable
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: undefined,
    });

    const firstRender = render(
      <PublicShell>
        <SavedPage />
      </PublicShell>,
    );

    const savedUnavailable = await screen.findByRole("region", { name: /^saved$/i });
    await user.click(
      await within(savedUnavailable).findByRole("button", {
        name: /^copy shortlist$/i,
      }),
    );

    expect(screen.getByRole("status")).toHaveTextContent(
      "Could not copy shortlist to clipboard",
    );
    firstRender.unmount();

    // Clipboard write rejected
    const writeText = vi
      .fn()
      .mockRejectedValue(new DOMException("Not allowed", "NotAllowedError"));
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText },
    });

    render(
      <PublicShell>
        <SavedPage />
      </PublicShell>,
    );

    const savedRejected = await screen.findByRole("region", { name: /^saved$/i });
    expect(screen.getByRole("status")).toBeEmptyDOMElement();
    await user.click(
      await within(savedRejected).findByRole("button", {
        name: /^copy shortlist$/i,
      }),
    );

    expect(writeText).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("status")).toHaveTextContent(
      "Could not copy shortlist to clipboard",
    );
  });
});
