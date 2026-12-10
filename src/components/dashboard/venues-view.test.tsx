import { render, screen, within } from "@testing-library/react";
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
