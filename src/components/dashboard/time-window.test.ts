import { parseTimeWindow, timeWindowFilter } from "./time-window";

// Thu, May 21 2026, 1:00 PM in Chicago (CDT, UTC-5).
const thursdayAfternoon = new Date("2026-05-21T18:00:00.000Z");

describe("timeWindowFilter", () => {
  it("matches tonight by the Chicago calendar day, not the UTC one", () => {
    const tonight = timeWindowFilter("tonight", thursdayAfternoon);

    // Thu 9:00 PM Chicago, already Friday in UTC.
    expect(tonight("2026-05-22T02:00:00.000Z")).toBe(true);
    // Thu 11:59 PM Chicago.
    expect(tonight("2026-05-22T04:59:00.000Z")).toBe(true);
    // Fri 12:00 AM Chicago.
    expect(tonight("2026-05-22T05:00:00.000Z")).toBe(false);
  });

  it("matches the next 7 days from today through six days ahead in Chicago", () => {
    const week = timeWindowFilter("week", thursdayAfternoon);

    expect(week("2026-05-21T20:00:00.000Z")).toBe(true);
    // Wed, May 27, 11:30 PM Chicago, already Thursday in UTC.
    expect(week("2026-05-28T04:30:00.000Z")).toBe(true);
    // Thu, May 28, 12:30 AM Chicago.
    expect(week("2026-05-28T05:30:00.000Z")).toBe(false);
    // Wed, May 20, 11:00 PM Chicago: yesterday, even though it is May 21 in UTC.
    expect(week("2026-05-21T04:00:00.000Z")).toBe(false);
  });

  it("matches the upcoming Friday through Sunday from a weekday", () => {
    const weekend = timeWindowFilter("weekend", thursdayAfternoon);

    // Thu 10:00 PM Chicago, already Friday in UTC.
    expect(weekend("2026-05-22T03:00:00.000Z")).toBe(false);
    // Fri, May 22, 10:00 PM Chicago, already Saturday in UTC.
    expect(weekend("2026-05-23T03:00:00.000Z")).toBe(true);
    // Sun, May 24, 11:00 PM Chicago, already Monday in UTC.
    expect(weekend("2026-05-25T04:00:00.000Z")).toBe(true);
    // Mon, May 25, 12:30 AM Chicago.
    expect(weekend("2026-05-25T05:30:00.000Z")).toBe(false);
  });

  it("keeps the current weekend through Sunday night in Chicago", () => {
    // Sun, May 24, 11:30 PM Chicago: already Monday in UTC.
    const weekend = timeWindowFilter("weekend", new Date("2026-05-25T04:30:00.000Z"));

    expect(weekend("2026-05-23T03:00:00.000Z")).toBe(true);
    expect(weekend("2026-05-25T04:45:00.000Z")).toBe(true);
    // Fri, May 29: next weekend.
    expect(weekend("2026-05-30T03:00:00.000Z")).toBe(false);
  });

  it("rolls over to the next Friday through Sunday on Monday in Chicago", () => {
    // Mon, May 25, 12:30 AM Chicago.
    const weekend = timeWindowFilter("weekend", new Date("2026-05-25T05:30:00.000Z"));

    // Sun, May 24, 11:00 PM Chicago: last weekend.
    expect(weekend("2026-05-25T04:00:00.000Z")).toBe(false);
    // Fri, May 29, 10:00 PM Chicago.
    expect(weekend("2026-05-30T03:00:00.000Z")).toBe(true);
    // Sun, May 31, 11:00 PM Chicago.
    expect(weekend("2026-06-01T04:00:00.000Z")).toBe(true);
  });

  it("matches every start for all", () => {
    const all = timeWindowFilter("all", thursdayAfternoon);

    expect(all("2026-05-21T20:00:00.000Z")).toBe(true);
    expect(all("2026-07-04T03:00:00.000Z")).toBe(true);
  });
});

describe("parseTimeWindow", () => {
  it("reads each known window from the url", () => {
    expect(parseTimeWindow("tonight")).toBe("tonight");
    expect(parseTimeWindow("weekend")).toBe("weekend");
    expect(parseTimeWindow("week")).toBe("week");
  });

  it("falls back to all for a missing, unknown or differently cased value", () => {
    expect(parseTimeWindow(null)).toBe("all");
    expect(parseTimeWindow("")).toBe("all");
    expect(parseTimeWindow("month")).toBe("all");
    expect(parseTimeWindow("TONIGHT")).toBe("all");
    expect(parseTimeWindow("toString")).toBe("all");
  });
});
