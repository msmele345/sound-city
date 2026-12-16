import { formatShortlist } from "./shortlist-export";

describe("formatShortlist", () => {
  it("formats a single saved event snapshot in America/Chicago time with its provenance URL", () => {
    const result = formatShortlist([
      {
        title: "Lemtom",
        startsAt: "2026-05-23T03:00:00.000Z",
        venueName: "smartbar",
        sourceUrl: "https://ra.co/events/123",
      },
    ]);

    expect(result).toBe(
      "Fri May 22 · 10:00 PM — Lemtom @ smartbar (https://ra.co/events/123)",
    );
  });

  it("omits the parenthesized URL when the provenance URL is missing or not HTTP/HTTPS", () => {
    const result = formatShortlist([
      {
        title: "Empty URL Night",
        startsAt: "2026-05-23T03:00:00.000Z",
        venueName: "Spybar",
        sourceUrl: "",
      },
      {
        title: "Unsafe Protocol Night",
        startsAt: "2026-05-23T04:00:00.000Z",
        venueName: "Podlasie",
        sourceUrl: "javascript:alert(1)",
      },
      {
        title: "Http Night",
        startsAt: "2026-05-23T05:00:00.000Z",
        venueName: "Metro",
        sourceUrl: "http://metrochicago.com/events/42",
      },
    ]);

    expect(result).toBe(
      [
        "Fri May 22 · 10:00 PM — Empty URL Night @ Spybar",
        "Fri May 22 · 11:00 PM — Unsafe Protocol Night @ Podlasie",
        "Sat May 23 · 12:00 AM — Http Night @ Metro (http://metrochicago.com/events/42)",
      ].join("\n"),
    );
  });

  it("orders multiple events chronologically across timezone offsets without mutating input", () => {
    const events = [
      {
        title: "Later By Clock",
        startsAt: "2026-11-21T23:00:00-06:00",
        venueName: "Spybar",
        sourceUrl: "https://example.com/later",
      },
      {
        title: "Earlier By Clock",
        startsAt: "2026-11-22T04:00:00.000Z",
        venueName: "smartbar",
        sourceUrl: "https://example.com/earlier",
      },
    ];
    const snapshotOrder = events.map((event) => event.title);

    const result = formatShortlist(events);

    expect(result).toBe(
      [
        "Sat Nov 21 · 10:00 PM — Earlier By Clock @ smartbar (https://example.com/earlier)",
        "Sat Nov 21 · 11:00 PM — Later By Clock @ Spybar (https://example.com/later)",
      ].join("\n"),
    );
    expect(events.map((event) => event.title)).toEqual(snapshotOrder);
  });

  it("returns an empty string when no events are provided", () => {
    expect(formatShortlist([])).toBe("");
  });

  it("formats both Chicago CST and CDT timestamps across UTC midnight", () => {
    const result = formatShortlist([
      {
        title: "Winter Session",
        startsAt: "2026-01-17T04:30:00.000Z",
        venueName: "Podlasie",
        sourceUrl: "https://example.com/winter",
      },
      {
        title: "Summer Afterhours",
        startsAt: "2026-07-05 07:15:00+00",
        venueName: "smartbar",
        sourceUrl: "https://example.com/summer",
      },
    ]);

    expect(result).toBe(
      [
        "Fri Jan 16 · 10:30 PM — Winter Session @ Podlasie (https://example.com/winter)",
        "Sun Jul 5 · 2:15 AM — Summer Afterhours @ smartbar (https://example.com/summer)",
      ].join("\n"),
    );
  });
});
