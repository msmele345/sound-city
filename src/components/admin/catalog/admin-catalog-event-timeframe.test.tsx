import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import { navigationStub } from "@/test/navigation-stub";

import { AdminShell } from "../admin-shell";
import { AdminCatalog } from "./admin-catalog";

const fetchMock = vi.fn();

const provenance = {
  id: "source_event",
  title: "Resident Advisor",
  url: "https://ra.co/events/1",
  lastVerifiedAt: "2026-05-15",
};

function eventRecord(slug: string, title: string, startsAt: string) {
  return {
    id: `event_${slug}`,
    citySlug: "chicago",
    title,
    slug,
    startsAt,
    venue: { name: "smartbar", slug: "smartbar", neighborhood: "Wrigleyville" },
    artists: [{ name: "Posthuman", slug: "posthuman" }],
    styles: ["techno"],
    source: provenance,
  };
}

function serveEvents(events: ReturnType<typeof eventRecord>[]) {
  fetchMock.mockResolvedValue({
    ok: true,
    json: async () => ({
      cities: [{ id: "city_chicago", name: "Chicago", slug: "chicago" }],
      venues: [],
      artists: [],
      events,
      sources: [provenance],
    }),
  });
}

function renderEvents() {
  navigationStub.pathname = "/admin";
  navigationStub.search = navigationStub.search || "?section=events";
  render(
    <AdminShell>
      <AdminCatalog />
    </AdminShell>,
  );
}

// Wednesday, Dec 9 2026, noon in Chicago.
const now = new Date("2026-12-09T18:00:00.000Z");

beforeEach(() => {
  fetchMock.mockReset();
  global.fetch = fetchMock;
  window.sessionStorage.clear();
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(now);
});

afterEach(() => {
  vi.useRealTimers();
});

describe("AdminCatalog event timeframe", () => {
  it("lists upcoming events by default and hides events that already happened", async () => {
    serveEvents([
      eventRecord("family-matters", "Family Matters", "2026-05-22T02:00:00.000Z"),
      eventRecord("lemtom", "Lemtom at Spybar", "2026-12-12T04:00:00.000Z"),
    ]);
    renderEvents();

    expect(
      await screen.findByRole("listitem", { name: /lemtom at spybar event record/i }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("listitem", { name: /family matters event record/i }),
    ).not.toBeInTheDocument();
    expect(
      within(screen.getByRole("radiogroup", { name: /show events/i })).getByRole(
        "radio",
        { name: /upcoming/i },
      ),
    ).toBeChecked();
  });

  it("counts each timeframe and stores the chosen one in the URL", async () => {
    const user = userEvent.setup({ delay: null });
    serveEvents([
      eventRecord("may-show", "May Show", "2026-05-22T02:00:00.000Z"),
      eventRecord("lemtom", "Lemtom at Spybar", "2026-12-12T04:00:00.000Z"),
      eventRecord("nov-show", "November Show", "2026-11-20T03:00:00.000Z"),
    ]);
    renderEvents();

    const timeframe = await screen.findByRole("radiogroup", { name: /show events/i });
    await screen.findByRole("listitem", { name: /lemtom at spybar event record/i });
    expect(within(timeframe).getByRole("radio", { name: "Upcoming (1)" })).toBeInTheDocument();
    expect(within(timeframe).getByRole("radio", { name: "All (3)" })).toBeInTheDocument();

    await user.click(within(timeframe).getByRole("radio", { name: "Past (2)" }));

    expect(navigationStub.replace).toHaveBeenCalledWith(
      "/admin?section=events&events=past",
      { scroll: false },
    );
  });

  it("opens on past events from the URL, most recent first", async () => {
    navigationStub.search = "?section=events&events=past";
    serveEvents([
      eventRecord("may-show", "May Show", "2026-05-22T02:00:00.000Z"),
      eventRecord("lemtom", "Lemtom at Spybar", "2026-12-12T04:00:00.000Z"),
      eventRecord("nov-show", "November Show", "2026-11-20T03:00:00.000Z"),
    ]);
    renderEvents();

    await screen.findByRole("listitem", { name: /may show event record/i });
    const rows = screen.getAllByRole("listitem", { name: /event record/i });
    expect(rows.map((row) => row.getAttribute("aria-label"))).toEqual([
      "November Show event record",
      "May Show event record",
    ]);
  });

  it("explains an empty timeframe instead of showing a blank list", async () => {
    serveEvents([
      eventRecord("may-show", "May Show", "2026-05-22T02:00:00.000Z"),
    ]);
    renderEvents();

    expect(await screen.findByText("No upcoming events.")).toBeInTheDocument();
  });

  it("keeps an event that started earlier tonight in upcoming", async () => {
    // 8pm Chicago on Dec 9: two hours before the clock below.
    vi.setSystemTime(new Date("2026-12-10T04:00:00.000Z"));
    serveEvents([
      eventRecord("tonight", "Tonight Show", "2026-12-10T02:00:00.000Z"),
    ]);
    renderEvents();

    expect(
      await screen.findByRole("listitem", { name: /tonight show event record/i }),
    ).toBeInTheDocument();
  });
});
