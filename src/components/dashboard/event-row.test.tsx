import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import { EventRow } from "./event-row";
import type { CatalogEvent } from "./types";

const event: CatalogEvent = {
  id: "event_lemtom",
  title: "Lemtom",
  startsAt: "2026-05-24T03:00:00.000Z",
  venue: {
    name: "Spybar",
    neighborhood: "River West",
    capacity: 200,
  },
  artists: [{ name: "Lemtom" }],
  styles: ["house"],
  source: {
    title: "Resident Advisor listing",
    url: "https://example.com/lemtom",
    lastVerifiedAt: "2026-05-15",
  },
};

function renderRow(variant: "recommendation" | "feed" | "compact", compact?: "venue" | "artist") {
  return render(
    <ol>
      <EventRow
        event={event}
        variant={variant}
        compact={compact}
        reason="House match."
        score={0.8}
      />
    </ol>,
  );
}

function expectSourceTitleLink() {
  const title = screen.getByRole("link", { name: /^lemtom$/i });
  expect(title).toHaveAttribute("href", "https://example.com/lemtom");
  expect(title).toHaveAttribute("target", "_blank");
  expect(screen.getByRole("heading", { name: /^lemtom$/i })).toBeInTheDocument();
}

describe("event row", () => {
  it("shows the match score as a percentage and keeps the spoken text", () => {
    renderRow("recommendation");
    expect(screen.getByText("80% match")).toBeInTheDocument();
    expect(screen.getByText("Match 80 percent")).toBeInTheDocument();
    expect(screen.queryByText("0.80")).not.toBeInTheDocument();
  });

  it("does not link a title when the source url is not http or https", () => {
    render(
      <ol>
        <EventRow
          event={{
            ...event,
            source: { ...event.source, url: "javascript:alert(1)" },
          }}
          variant="feed"
        />
      </ol>,
    );

    expect(screen.queryByRole("link", { name: /^lemtom$/i })).not.toBeInTheDocument();
    expect(screen.getByRole("heading", { name: /^lemtom$/i })).toBeInTheDocument();
  });

  it("links a recommendation title to the source page in a new tab", () => {
    renderRow("recommendation");
    expectSourceTitleLink();
  });

  it("links a feed title to the source page in a new tab", () => {
    renderRow("feed");
    expectSourceTitleLink();
  });

  it("links a compact venue title to the source page in a new tab", () => {
    renderRow("compact", "venue");
    expectSourceTitleLink();
  });

  it("links a compact artist title to the source page in a new tab", () => {
    renderRow("compact", "artist");
    expectSourceTitleLink();
  });

  it("shows a quiet Calendar button on recommendation, feed, and saved rows and triggers onCalendar", async () => {
    const user = userEvent.setup({ delay: null });

    for (const variant of ["recommendation", "feed", "saved"] as const) {
      const onCalendar = vi.fn();
      const { unmount } = render(
        <ol>
          <EventRow
            event={event}
            variant={variant}
            reason="House match."
            score={0.8}
            onCalendar={onCalendar}
          />
        </ol>,
      );

      const button = screen.getByRole("button", { name: /^add lemtom to calendar$/i });
      expect(button).toHaveTextContent(/^Calendar$/);
      expect(button).toHaveAttribute("type", "button");

      await user.click(button);
      expect(onCalendar).toHaveBeenCalledTimes(1);
      unmount();
    }
  });

  it("omits the Calendar button on compact rows and dismissed rows", () => {
    const onCalendar = vi.fn();

    for (const props of [
      { variant: "compact" as const, compact: "venue" as const },
      { variant: "compact" as const, compact: "artist" as const },
      { variant: "feed" as const, dismissed: true },
      { variant: "saved" as const, dismissed: true },
    ]) {
      const { unmount } = render(
        <ol>
          <EventRow event={event} {...props} onCalendar={onCalendar} />
        </ol>,
      );

      expect(
        screen.queryByRole("button", { name: /calendar/i }),
      ).not.toBeInTheDocument();
      unmount();
    }
  });

  it("cross-links venue and artists on recommendation rows with touch-sized quiet links", () => {
    render(
      <ol>
        <EventRow
          event={{
            ...event,
            venue: { ...event.venue, slug: "spybar" },
            artists: [
              { name: "Lemtom", slug: "lemtom" },
              { name: "Posthuman", slug: "posthuman" },
            ],
          }}
          variant="recommendation"
          reason="House match."
          score={0.8}
        />
      </ol>,
    );

    const venueLink = screen.getByRole("link", { name: /^spybar on venues$/i });
    expect(venueLink).toHaveAttribute("href", "/venues#venue-spybar");
    expect(venueLink).toHaveTextContent("Spybar");
    expect(venueLink.className).toContain("min-h-9");
    expect(venueLink.className).toContain("min-w-9");
    expect(venueLink.className).toContain("pointer-coarse:min-h-11");
    expect(venueLink.className).toContain("pointer-coarse:min-w-11");
    expect(venueLink.className).not.toContain("border");

    const lemtomArtistLink = screen.getByRole("link", {
      name: /^lemtom on artists$/i,
    });
    expect(lemtomArtistLink).toHaveAttribute("href", "/artists#artist-lemtom");
    expect(lemtomArtistLink).toHaveTextContent("Lemtom");
    expect(lemtomArtistLink.className).toContain("min-h-9");
    expect(lemtomArtistLink.className).toContain("pointer-coarse:min-h-11");

    const posthumanLink = screen.getByRole("link", {
      name: /^posthuman on artists$/i,
    });
    expect(posthumanLink).toHaveAttribute("href", "/artists#artist-posthuman");

    // Primary event title link remains distinct from the artist cross-link.
    expectSourceTitleLink();
  });

  it("cross-links venue and artists on feed rows and falls back to plain text when slugs are absent", () => {
    render(
      <ol>
        <EventRow
          event={{
            ...event,
            venue: { ...event.venue, slug: "spybar" },
            artists: [
              { name: "Posthuman", slug: "posthuman" },
              { name: "Guest Selector" },
            ],
          }}
          variant="feed"
        />
      </ol>,
    );

    const venueLink = screen.getByRole("link", { name: /^spybar on venues$/i });
    expect(venueLink).toHaveAttribute("href", "/venues#venue-spybar");

    const artistLink = screen.getByRole("link", {
      name: /^posthuman on artists$/i,
    });
    expect(artistLink).toHaveAttribute("href", "/artists#artist-posthuman");

    expect(screen.getByText("Guest Selector")).toBeInTheDocument();
    expect(
      screen.queryByRole("link", { name: /guest selector/i }),
    ).not.toBeInTheDocument();
  });

  it("falls back to plain text for venue and artists when slugs are missing or blank", () => {
    render(
      <ol>
        <EventRow
          event={{
            ...event,
            venue: { ...event.venue, slug: "   " },
            artists: [{ name: "Lemtom" }, { name: "Blank Slug", slug: "" }],
          }}
          variant="recommendation"
          reason="House match."
          score={0.8}
        />
      </ol>,
    );

    expect(screen.getByText(/spybar/i)).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /spybar/i })).not.toBeInTheDocument();
    expect(
      screen.queryByRole("link", { name: /lemtom on artists/i }),
    ).not.toBeInTheDocument();
    expect(screen.getByText("Blank Slug")).toBeInTheDocument();
    expect(
      screen.queryByRole("link", { name: /blank slug/i }),
    ).not.toBeInTheDocument();
  });

  it("links artists on compact venue rows without showing the venue name", () => {
    render(
      <ol>
        <EventRow
          event={{
            ...event,
            title: "Family Matters",
            venue: { ...event.venue, slug: "smartbar", name: "smartbar" },
            artists: [
              { name: "Posthuman", slug: "posthuman" },
              { name: "Unlinked Opener" },
            ],
          }}
          variant="compact"
          compact="venue"
        />
      </ol>,
    );

    const artistLink = screen.getByRole("link", {
      name: /^posthuman on artists$/i,
    });
    expect(artistLink).toHaveAttribute("href", "/artists#artist-posthuman");
    expect(artistLink.className).toContain("min-h-9");
    expect(artistLink.className).toContain("pointer-coarse:min-h-11");
    expect(screen.getByText("Unlinked Opener")).toBeInTheDocument();
    expect(
      screen.queryByRole("link", { name: /unlinked opener/i }),
    ).not.toBeInTheDocument();
    expect(screen.queryByText(/smartbar/i)).not.toBeInTheDocument();
  });

  it("links the venue on compact artist rows and falls back when the venue slug is absent", () => {
    const { rerender } = render(
      <ol>
        <EventRow
          event={{
            ...event,
            title: "Family Matters",
            venue: { ...event.venue, name: "smartbar", slug: "smartbar" },
          }}
          variant="compact"
          compact="artist"
        />
      </ol>,
    );

    const venueLink = screen.getByRole("link", { name: /^smartbar on venues$/i });
    expect(venueLink).toHaveAttribute("href", "/venues#venue-smartbar");
    expect(venueLink.className).toContain("min-h-9");
    expect(venueLink.className).toContain("pointer-coarse:min-h-11");

    rerender(
      <ol>
        <EventRow
          event={{
            ...event,
            title: "Family Matters",
            venue: { ...event.venue, name: "smartbar", slug: undefined },
          }}
          variant="compact"
          compact="artist"
        />
      </ol>,
    );

    expect(screen.getByText(/smartbar/i)).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /smartbar/i })).not.toBeInTheDocument();
  });

  it("keeps saved snapshot rows without slugs as plain text", () => {
    render(
      <ol>
        <EventRow
          event={{
            ...event,
            venue: { name: "Spybar", neighborhood: "River West", capacity: null },
            artists: [],
          }}
          variant="saved"
        />
      </ol>,
    );

    expect(screen.getByText(/spybar/i)).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /spybar/i })).not.toBeInTheDocument();
  });
});
