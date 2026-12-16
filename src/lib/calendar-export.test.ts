import { buildCalendarInvite } from "./calendar-export";

describe("calendar export", () => {
  it("builds an RFC 5545 single-event .ics invite with UTC timestamps and Chicago-date filename", () => {
    const invite = buildCalendarInvite(
      {
        id: "event_lemtom",
        title: "Lemtom",
        startsAt: "2026-05-24T03:00:00.000Z", // Sat May 23 10:00 PM CDT in Chicago
        venueName: "Spybar",
        neighborhood: "River West",
        sourceUrl: "https://ra.co/events/2412925",
      },
      { now: new Date("2026-05-15T12:34:56.000Z") },
    );

    expect(invite).not.toBeNull();
    expect(invite!.filename).toBe("lemtom-2026-05-23.ics");

    const lines = invite!.content.split("\r\n");
    expect(lines).toEqual([
      "BEGIN:VCALENDAR",
      "VERSION:2.0",
      "PRODID:-//Sound City//Chicago Events//EN",
      "CALSCALE:GREGORIAN",
      "METHOD:PUBLISH",
      "BEGIN:VEVENT",
      "UID:event_lemtom@soundcity.chicago",
      "DTSTAMP:20260515T123456Z",
      "DTSTART:20260524T030000Z",
      "DTEND:20260524T060000Z",
      "SUMMARY:Lemtom",
      "LOCATION:Spybar\\, River West",
      "URL:https://ra.co/events/2412925",
      "DESCRIPTION:Verified event page: https://ra.co/events/2412925",
      "END:VEVENT",
      "END:VCALENDAR",
      "",
    ]);
  });

  it("folds lines longer than 75 UTF-8 octets with CRLF plus a single space", () => {
    const longTitle =
      "Warehouse Session: Extended Late Night Set with Special Guests in Chicago — Part II";
    const invite = buildCalendarInvite(
      {
        id: "event_long",
        title: longTitle,
        startsAt: "2026-05-24T03:00:00.000Z",
        venueName: "Radius",
        neighborhood: "Pilsen",
        sourceUrl:
          "https://ra.co/events/2412925?utm_medium=calendar&ref=sound-city-chicago-underground",
      },
      { now: new Date("2026-05-15T12:00:00.000Z") },
    );

    expect(invite).not.toBeNull();
    const encoder = new TextEncoder();
    const rawLines = invite!.content.split("\r\n").slice(0, -1);
    for (const line of rawLines) {
      expect(encoder.encode(line).length).toBeLessThanOrEqual(75);
    }

    // Unfolding (removing CRLF + single space) restores the full SUMMARY and URL intact.
    const unfolded = invite!.content.replace(/\r\n /g, "");
    expect(unfolded).toContain(`SUMMARY:${longTitle}`);
    expect(unfolded).toContain(
      "URL:https://ra.co/events/2412925?utm_medium=calendar&ref=sound-city-chicago-underground",
    );
  });

  it("escapes backslashes, commas, semicolons, and newlines in text fields without altering the URL property", () => {
    const invite = buildCalendarInvite(
      {
        id: "event_escape",
        title: "Acid\\House; Set, Vol. 1\r\nLine 2\nLine 3",
        startsAt: "2026-05-24T03:00:00.000Z",
        venueName: "Room A; Main, Hall",
        neighborhood: "Pilsen\\West",
        sourceUrl: "https://example.com/events/a,b;c?x=1",
      },
      { now: new Date("2026-05-15T12:00:00.000Z") },
    );

    expect(invite).not.toBeNull();
    const unfolded = invite!.content.replace(/\r\n /g, "");
    expect(unfolded).toContain(
      "SUMMARY:Acid\\\\House\\; Set\\, Vol. 1\\nLine 2\\nLine 3\r\n",
    );
    expect(unfolded).toContain(
      "LOCATION:Room A\\; Main\\, Hall\\, Pilsen\\\\West\r\n",
    );
    expect(unfolded).toContain("URL:https://example.com/events/a,b;c?x=1\r\n");
    expect(unfolded).toContain(
      "DESCRIPTION:Verified event page: https://example.com/events/a\\,b\\;c?x=1\r\n",
    );
  });

  it("converts Chicago CDT, CST, offset, and Postgres timestamps to UTC and derives the Chicago filename date", () => {
    const winter = buildCalendarInvite(
      {
        id: "event_winter",
        title: "Winter Night",
        startsAt: "2026-01-17T22:00:00-06:00", // CST: Sat Jan 17 -> Sun Jan 18 04:00Z
        venueName: "smartbar",
        neighborhood: "Wrigleyville",
      },
      { now: new Date("2026-01-10T00:00:00.000Z") },
    );

    expect(winter).not.toBeNull();
    expect(winter!.filename).toBe("winter-night-2026-01-17.ics");
    expect(winter!.content).toContain("DTSTART:20260118T040000Z\r\n");
    expect(winter!.content).toContain("DTEND:20260118T070000Z\r\n");

    const summerOffset = buildCalendarInvite(
      {
        id: "event_summer",
        title: "Summer Night",
        startsAt: "2026-07-11T23:30:00-05:00", // CDT: Sat Jul 11 -> Sun Jul 12 04:30Z
      },
      { now: new Date("2026-07-01T00:00:00.000Z") },
    );

    expect(summerOffset).not.toBeNull();
    expect(summerOffset!.filename).toBe("summer-night-2026-07-11.ics");
    expect(summerOffset!.content).toContain("DTSTART:20260712T043000Z\r\n");
    expect(summerOffset!.content).toContain("DTEND:20260712T073000Z\r\n");

    const postgresTimestamp = buildCalendarInvite(
      {
        id: "event_pg",
        title: "Late Start",
        startsAt: "2026-05-22 02:00:00+00", // CDT: Thu May 21 9:00 PM
      },
      { now: new Date("2026-05-15T00:00:00.000Z") },
    );

    expect(postgresTimestamp).not.toBeNull();
    expect(postgresTimestamp!.filename).toBe("late-start-2026-05-21.ics");
    expect(postgresTimestamp!.content).toContain("DTSTART:20260522T020000Z\r\n");
    expect(postgresTimestamp!.content).toContain("DTEND:20260522T050000Z\r\n");
  });

  it("omits optional fields cleanly and excludes non-HTTP provenance URLs", () => {
    const bare = buildCalendarInvite(
      {
        id: "event_minimal",
        title: "Minimal Night",
        startsAt: "2026-05-24T03:00:00.000Z",
        sourceUrl: "javascript:alert(1)",
      },
      { now: new Date("2026-05-15T00:00:00.000Z") },
    );

    expect(bare).not.toBeNull();
    expect(bare!.content).not.toContain("LOCATION:");
    expect(bare!.content).not.toContain("URL:");
    expect(bare!.content).not.toContain("DESCRIPTION:");

    const venueAndAddress = buildCalendarInvite(
      {
        id: "event_addr",
        title: "Full Venue",
        startsAt: "2026-05-24T03:00:00.000Z",
        venueName: "Spybar",
        address: "646 N Franklin St",
        neighborhood: "River North",
        sourceUrl: "ftp://example.com/nope",
      },
      { now: new Date("2026-05-15T00:00:00.000Z") },
    );

    expect(venueAndAddress).not.toBeNull();
    expect(venueAndAddress!.content).toContain(
      "LOCATION:Spybar\\, 646 N Franklin St\\, River North\r\n",
    );
    expect(venueAndAddress!.content).not.toContain("URL:");

    const venueOnly = buildCalendarInvite(
      {
        id: "event_venue_only",
        title: "Venue Only",
        startsAt: "2026-05-24T03:00:00.000Z",
        venueName: "smartbar",
        neighborhood: "   ",
      },
      { now: new Date("2026-05-15T00:00:00.000Z") },
    );

    expect(venueOnly).not.toBeNull();
    expect(venueOnly!.content).toContain("LOCATION:smartbar\r\n");
  });

  it("sanitizes filenames across accents, punctuation, length limits, and symbol-only titles", () => {
    const punctuated = buildCalendarInvite({
      id: "event_punct",
      title: "Café Déjà Vu / Night #2: (Live!) <2026>",
      startsAt: "2026-05-24T03:00:00.000Z",
    });
    expect(punctuated!.filename).toBe("cafe-deja-vu-night-2-live-2026-2026-05-23.ics");

    const symbolsOnly = buildCalendarInvite({
      id: "event_symbols",
      title: "??? /// !!!",
      startsAt: "2026-05-24T03:00:00.000Z",
    });
    expect(symbolsOnly!.filename).toBe("sound-city-event-2026-05-23.ics");

    const veryLong = buildCalendarInvite({
      id: "event_long_name",
      title: "a".repeat(120),
      startsAt: "2026-05-24T03:00:00.000Z",
    });
    expect(veryLong!.filename).toBe(`${"a".repeat(64)}-2026-05-23.ics`);
  });

  it("returns null for unparseable start times and sanitizes unsafe characters in UID", () => {
    expect(
      buildCalendarInvite({
        id: "event_bad_date",
        title: "Broken Time",
        startsAt: "not-a-date",
      }),
    ).toBeNull();

    const weirdId = buildCalendarInvite({
      id: "evt 123\r\nSUMMARY:Injected;bad",
      title: "Clean Event",
      startsAt: "2026-05-24T03:00:00.000Z",
    });
    expect(weirdId).not.toBeNull();
    expect(weirdId!.content).toContain("UID:evt-123-SUMMARY-Injected-bad@soundcity.chicago\r\n");
    expect(weirdId!.content).not.toContain("SUMMARY:Injected");
  });
});
