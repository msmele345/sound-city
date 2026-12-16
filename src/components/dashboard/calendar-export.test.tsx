import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import EventsPage from "@/app/(public)/events/page";
import ArtistsPage from "@/app/(public)/artists/page";
import SavedPage from "@/app/(public)/saved/page";
import VenuesPage from "@/app/(public)/venues/page";
import { navigationStub } from "@/test/navigation-stub";

import { HomeView } from "./home-view";
import { PublicShell } from "./public-shell";

const storageKey = "sound-city.local-profile.v1";

const fetchMock = vi.fn();

type CapturedDownload = {
  filename: string;
  href: string;
  blob: Blob;
};

function stubIcsDownload() {
  const downloads: CapturedDownload[] = [];
  const blobs = new Map<string, Blob>();
  let nextId = 0;

  const originalCreate = URL.createObjectURL;
  const originalRevoke = URL.revokeObjectURL;

  const createObjectURL = vi.fn((blob: Blob) => {
    const url = `blob:sound-city-test-${++nextId}`;
    blobs.set(url, blob);
    return url;
  });
  const revokeObjectURL = vi.fn();

  URL.createObjectURL = createObjectURL as typeof URL.createObjectURL;
  URL.revokeObjectURL = revokeObjectURL;

  const clickSpy = vi
    .spyOn(HTMLAnchorElement.prototype, "click")
    .mockImplementation(function (this: HTMLAnchorElement) {
      const blob = blobs.get(this.href);
      if (blob) {
        downloads.push({
          filename: this.download,
          href: this.href,
          blob,
        });
      }
    });

  return {
    downloads,
    createObjectURL,
    revokeObjectURL,
    restore() {
      clickSpy.mockRestore();
      URL.createObjectURL = originalCreate;
      URL.revokeObjectURL = originalRevoke;
    },
  };
}

function readBlobText(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ""));
    reader.onerror = () => reject(reader.error ?? new Error("Failed to read Blob"));
    reader.readAsText(blob);
  });
}

const sampleEvent = {
  id: "event_lemtom",
  title: "Lemtom",
  startsAt: "2030-05-24T03:00:00.000Z",
  venue: {
    name: "Spybar",
    neighborhood: "River West",
    capacity: 200,
  },
  artists: [{ name: "Lemtom" }],
  styles: ["house"],
  source: {
    title: "Resident Advisor",
    url: "https://ra.co/events/2412925",
    lastVerifiedAt: "2026-05-15",
  },
};

let downloadStub: ReturnType<typeof stubIcsDownload>;

beforeEach(() => {
  fetchMock.mockReset();
  global.fetch = fetchMock;
  window.localStorage.clear();
  downloadStub = stubIcsDownload();
});

afterEach(() => {
  downloadStub.restore();
});

describe("Calendar (.ics) export across views", () => {
  it("downloads an .ics invite and announces confirmation from For You recommendation rows", async () => {
    const user = userEvent.setup({ delay: null });
    navigationStub.pathname = "/";
    fetchMock.mockResolvedValue({
      ok: true,
      json: async () => ({ city: { slug: "chicago" }, events: [sampleEvent] }),
    });

    render(
      <PublicShell>
        <HomeView />
      </PublicShell>,
    );

    const forYou = screen.getByRole("region", { name: /for you/i });
    const row = (
      await within(forYou).findByRole("heading", { name: /^lemtom$/i })
    ).closest("li");
    expect(row).not.toBeNull();

    const calendarButton = within(row!).getByRole("button", {
      name: /^add lemtom to calendar$/i,
    });
    expect(calendarButton).toHaveTextContent(/^Calendar$/);

    await user.click(calendarButton);

    expect(downloadStub.downloads).toHaveLength(1);
    expect(downloadStub.downloads[0].filename).toBe("lemtom-2030-05-23.ics");
    expect(downloadStub.downloads[0].blob.type).toBe("text/calendar;charset=utf-8");

    const content = await readBlobText(downloadStub.downloads[0].blob);
    expect(content).toContain("BEGIN:VCALENDAR\r\n");
    expect(content).toContain("UID:event_lemtom@soundcity.chicago\r\n");
    expect(content).toContain("DTSTART:20300524T030000Z\r\n");
    expect(content).toContain("DTEND:20300524T060000Z\r\n");
    expect(content).toContain("SUMMARY:Lemtom\r\n");
    expect(content).toContain("LOCATION:Spybar\\, River West\r\n");
    expect(content).toContain("URL:https://ra.co/events/2412925\r\n");

    expect(screen.getByRole("status")).toHaveTextContent(
      "Downloaded calendar invite for Lemtom",
    );

    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(downloadStub.revokeObjectURL).toHaveBeenCalledWith(
      downloadStub.downloads[0].href,
    );
  });

  it("downloads from Events feed rows, hides Calendar while dismissed, and restores it", async () => {
    const user = userEvent.setup({ delay: null });
    navigationStub.pathname = "/events";
    fetchMock.mockResolvedValue({
      ok: true,
      json: async () => ({ city: { slug: "chicago" }, events: [sampleEvent] }),
    });

    render(
      <PublicShell>
        <EventsPage />
      </PublicShell>,
    );

    const feed = screen.getByRole("region", { name: /latest events/i });
    const row = (
      await within(feed).findByRole("heading", { name: /^lemtom$/i })
    ).closest("li");
    expect(row).not.toBeNull();

    await user.click(
      within(row!).getByRole("button", { name: /^add lemtom to calendar$/i }),
    );
    expect(downloadStub.downloads).toHaveLength(1);
    expect(downloadStub.downloads[0].filename).toBe("lemtom-2030-05-23.ics");
    expect(screen.getByRole("status")).toHaveTextContent(
      "Downloaded calendar invite for Lemtom",
    );

    await user.click(within(row!).getByRole("button", { name: /^dismiss$/i }));
    expect(
      within(row!).queryByRole("button", { name: /calendar/i }),
    ).not.toBeInTheDocument();

    await user.click(within(row!).getByRole("button", { name: /^restore$/i }));
    expect(
      within(row!).getByRole("button", { name: /^add lemtom to calendar$/i }),
    ).toBeInTheDocument();
  });

  it("exposes Calendar only on upcoming saved rows (from stored snapshots) and omits it on past, attended, and dismissed rows", async () => {
    const user = userEvent.setup({ delay: null });
    navigationStub.pathname = "/saved";
    window.localStorage.setItem(
      storageKey,
      JSON.stringify({
        actions: {
          savedEventIds: ["event_upcoming", "event_past"],
          dismissedEventIds: ["event_dismissed"],
          attendedEventIds: ["event_attended"],
          savedSnapshots: [
            {
              id: "event_upcoming",
              title: "Upcoming Snapshot",
              startsAt: "2030-05-24T03:00:00.000Z",
              venueName: "smartbar",
              neighborhood: "Wrigleyville",
              sourceUrl: "https://example.com/upcoming",
            },
            {
              id: "event_past",
              title: "Past Snapshot",
              startsAt: "2020-01-01T03:00:00.000Z",
              venueName: "Spybar",
              neighborhood: "River West",
              sourceUrl: "https://example.com/past",
            },
          ],
          attendedSnapshots: [
            {
              id: "event_attended",
              title: "Attended Snapshot",
              startsAt: "2030-06-01T03:00:00.000Z",
              venueName: "Podlasie Club",
              neighborhood: "Avondale",
              sourceUrl: "https://example.com/attended",
            },
          ],
        },
      }),
    );

    // Feed has only the dismissed event; upcoming saved snapshot is NOT in the catalog.
    fetchMock.mockResolvedValue({
      ok: true,
      json: async () => ({
        events: [
          {
            ...sampleEvent,
            id: "event_dismissed",
            title: "Dismissed Night",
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

    const upcomingRow = (
      await within(saved).findByRole("heading", { name: /^upcoming snapshot$/i })
    ).closest("li");
    const pastRow = within(saved)
      .getByRole("heading", { name: /^past snapshot$/i })
      .closest("li");
    const attendedRow = within(saved)
      .getByRole("heading", { name: /^attended snapshot$/i })
      .closest("li");
    const dismissedRow = (
      await within(saved).findByRole("heading", { name: /^dismissed night$/i })
    ).closest("li");

    expect(upcomingRow).not.toBeNull();
    expect(pastRow).not.toBeNull();
    expect(attendedRow).not.toBeNull();
    expect(dismissedRow).not.toBeNull();

    // Past, attended, and dismissed rows must not expose Calendar
    expect(within(pastRow!).queryByRole("button", { name: /calendar/i })).not.toBeInTheDocument();
    expect(
      within(attendedRow!).queryByRole("button", { name: /calendar/i }),
    ).not.toBeInTheDocument();
    expect(
      within(dismissedRow!).queryByRole("button", { name: /calendar/i }),
    ).not.toBeInTheDocument();

    // Upcoming saved snapshot downloads cleanly without needing catalog data
    await user.click(
      within(upcomingRow!).getByRole("button", {
        name: /^add upcoming snapshot to calendar$/i,
      }),
    );

    expect(downloadStub.downloads).toHaveLength(1);
    expect(downloadStub.downloads[0].filename).toBe("upcoming-snapshot-2030-05-23.ics");
    const content = await readBlobText(downloadStub.downloads[0].blob);
    expect(content).toContain("UID:event_upcoming@soundcity.chicago\r\n");
    expect(content).toContain("LOCATION:smartbar\\, Wrigleyville\r\n");
    expect(content).toContain("URL:https://example.com/upcoming\r\n");
    expect(screen.getByRole("status")).toHaveTextContent(
      "Downloaded calendar invite for Upcoming Snapshot",
    );
  });

  it("does not add a Calendar button to compact upcoming rows on Venues or Artists", async () => {
    fetchMock.mockImplementation((url: string) => {
      if (url === "/api/catalog/events?city=chicago") {
        return Promise.resolve({
          ok: true,
          json: async () => ({
            events: [
              {
                ...sampleEvent,
                venue: { ...sampleEvent.venue, slug: "spybar" },
                artists: [{ name: "Lemtom", slug: "lemtom" }],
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
                id: "venue_spybar",
                citySlug: "chicago",
                name: "Spybar",
                slug: "spybar",
                neighborhood: "River West",
                address: "646 N Franklin St",
                capacity: 200,
                source: {
                  title: "Spybar",
                  url: "https://spybarchicago.com",
                  lastVerifiedAt: "2026-05-15",
                },
                signals: [],
              },
            ],
          }),
        });
      }
      if (url === "/api/catalog/showcase?city=chicago") {
        return Promise.resolve({
          ok: true,
          json: async () => ({
            artist: {
              id: "artist_lemtom",
              citySlug: "chicago",
              name: "Lemtom",
              slug: "lemtom",
              bio: "Chicago selector.",
              styles: ["house"],
              showcase: true,
              source: {
                title: "Resident Advisor",
                url: "https://ra.co/dj/lemtom",
                lastVerifiedAt: "2026-05-15",
              },
              links: [],
            },
          }),
        });
      }
      return Promise.resolve({ ok: true, json: async () => ({ artists: [] }) });
    });

    navigationStub.pathname = "/venues";
    const venuesRender = render(
      <PublicShell>
        <VenuesPage />
      </PublicShell>,
    );
    expect(await screen.findByRole("heading", { name: /^lemtom$/i })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /calendar/i })).not.toBeInTheDocument();
    venuesRender.unmount();

    navigationStub.pathname = "/artists";
    render(
      <PublicShell>
        <ArtistsPage />
      </PublicShell>,
    );
    expect(await screen.findByRole("heading", { name: /^lemtom$/i, level: 5 })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /calendar/i })).not.toBeInTheDocument();
  });

  it("announces a fallback status cleanly when object URL download is unavailable", async () => {
    const user = userEvent.setup({ delay: null });
    navigationStub.pathname = "/events";
    fetchMock.mockResolvedValue({
      ok: true,
      json: async () => ({ city: { slug: "chicago" }, events: [sampleEvent] }),
    });

    // Simulate an environment without URL.createObjectURL
    URL.createObjectURL = undefined as unknown as typeof URL.createObjectURL;

    render(
      <PublicShell>
        <EventsPage />
      </PublicShell>,
    );

    const row = (
      await screen.findByRole("heading", { name: /^lemtom$/i })
    ).closest("li");
    expect(row).not.toBeNull();

    await user.click(
      within(row!).getByRole("button", { name: /^add lemtom to calendar$/i }),
    );

    expect(screen.getByRole("status")).toHaveTextContent(
      "Could not download calendar invite for Lemtom",
    );
  });
});
