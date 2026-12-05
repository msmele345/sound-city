import { chicagoInputValue, chicagoStartToUtc, parseStartsAt } from "./chicago-time";

// 2026 clock changes in Chicago: spring forward Mar 8 at 2:00 AM (2:00–2:59
// never happens), fall back Nov 1 at 2:00 AM (1:00–1:59 happens twice).
describe("chicagoStartToUtc", () => {
  it("converts a standard-time start (UTC-6)", () => {
    expect(chicagoStartToUtc("2026-01-14T23:00")).toEqual({
      ok: true,
      startsAt: "2026-01-15T05:00:00.000Z",
    });
  });

  it("converts a daylight-time start (UTC-5)", () => {
    expect(chicagoStartToUtc("2026-05-21T21:00")).toEqual({
      ok: true,
      startsAt: "2026-05-22T02:00:00.000Z",
    });
  });

  it("rejects a start time skipped when clocks spring forward", () => {
    expect(chicagoStartToUtc("2026-03-08T02:30")).toEqual({
      ok: false,
      error:
        "That time does not exist in Chicago: clocks skip from 2:00 to 3:00 AM that night. Choose another start time.",
    });
  });

  it("converts the minutes on either side of the spring-forward gap", () => {
    expect(chicagoStartToUtc("2026-03-08T01:59")).toEqual({
      ok: true,
      startsAt: "2026-03-08T07:59:00.000Z",
    });
    expect(chicagoStartToUtc("2026-03-08T03:00")).toEqual({
      ok: true,
      startsAt: "2026-03-08T08:00:00.000Z",
    });
  });

  it("uses the first occurrence of a time repeated when clocks fall back", () => {
    expect(chicagoStartToUtc("2026-11-01T01:30")).toEqual({
      ok: true,
      startsAt: "2026-11-01T06:30:00.000Z",
    });
  });

  it("keeps the original moment when the Chicago time is unchanged", () => {
    // The second 1:30 AM, with seconds the form cannot show.
    const original = "2026-11-01T07:30:15.000Z";

    expect(chicagoStartToUtc("2026-11-01T01:30", original)).toEqual({
      ok: true,
      startsAt: "2026-11-01T07:30:15.000Z",
    });
  });

  it("keeps the first occurrence of a repeated hour, with its seconds, when unchanged", () => {
    expect(chicagoStartToUtc("2026-11-01T01:30", "2026-11-01 01:30:15-05")).toEqual({
      ok: true,
      startsAt: "2026-11-01T06:30:15.000Z",
    });
  });

  it("keeps a stored Postgres start at the same moment when unchanged", () => {
    expect(chicagoStartToUtc("2026-11-01T01:30", "2026-11-01 01:30:15-06")).toEqual({
      ok: true,
      startsAt: "2026-11-01T07:30:15.000Z",
    });
    expect(chicagoStartToUtc("2026-05-21T21:00", "2026-05-22 02:00:45+00")).toEqual({
      ok: true,
      startsAt: "2026-05-22T02:00:45.000Z",
    });
  });

  it("uses the first occurrence when a changed time lands in the repeated hour", () => {
    expect(chicagoStartToUtc("2026-11-01T01:30", "2026-11-01T05:00:00.000Z")).toEqual({
      ok: true,
      startsAt: "2026-11-01T06:30:00.000Z",
    });
  });
});

describe("chicagoInputValue", () => {
  it("shows the Chicago wall-clock minute for ISO and Postgres timestamps", () => {
    expect(chicagoInputValue("2026-05-22T02:00:00.000Z")).toBe("2026-05-21T21:00");
    expect(chicagoInputValue("2026-05-22 02:00:00+00")).toBe("2026-05-21T21:00");
    expect(chicagoInputValue("2026-05-21 21:00:45-05")).toBe("2026-05-21T21:00");
    expect(chicagoInputValue("2026-01-15T05:00:00.000Z")).toBe("2026-01-14T23:00");
  });

  it("shows both occurrences of a repeated fall-back hour as the same Chicago time", () => {
    expect(chicagoInputValue("2026-11-01T06:30:00.000Z")).toBe("2026-11-01T01:30");
    expect(chicagoInputValue("2026-11-01T07:30:00.000Z")).toBe("2026-11-01T01:30");
  });
});

describe("parseStartsAt", () => {
  it("reads ISO timestamps and Postgres timestamps with an offset", () => {
    expect(parseStartsAt("2026-05-22T02:00:00.000Z")?.toISOString()).toBe(
      "2026-05-22T02:00:00.000Z",
    );
    expect(parseStartsAt("2026-05-22 02:00:45.25+00")?.toISOString()).toBe(
      "2026-05-22T02:00:45.250Z",
    );
    expect(parseStartsAt("2026-05-21 21:00:00-05")?.toISOString()).toBe(
      "2026-05-22T02:00:00.000Z",
    );
    expect(parseStartsAt("2026-05-22 07:30:00+05:30")?.toISOString()).toBe(
      "2026-05-22T02:00:00.000Z",
    );
  });

  it("refuses a timestamp without an offset or that is not a time at all", () => {
    expect(parseStartsAt("2026-05-21T21:00")).toBeNull();
    expect(parseStartsAt("not a time")).toBeNull();
  });
});

describe("in any browser time zone", () => {
  const originalTimeZone = process.env.TZ;
  afterEach(() => {
    process.env.TZ = originalTimeZone;
  });

  it.each([
    ["Asia/Tokyo", -540],
    ["America/Los_Angeles", 480],
    ["UTC", 0],
  ])(
    "gives the same Chicago times in %s",
    (timeZone, januaryOffsetMinutes) => {
      process.env.TZ = timeZone;
      // The browser time zone really changed.
      expect(new Date(Date.UTC(2026, 0, 15)).getTimezoneOffset()).toBe(
        januaryOffsetMinutes,
      );

      expect(chicagoInputValue("2026-05-22 02:00:00+00")).toBe("2026-05-21T21:00");
      expect(chicagoStartToUtc("2026-05-21T21:00")).toEqual({
        ok: true,
        startsAt: "2026-05-22T02:00:00.000Z",
      });
      expect(chicagoStartToUtc("2026-11-01T01:30").ok).toBe(true);
      expect(chicagoStartToUtc("2026-03-08T02:30").ok).toBe(false);
    },
  );
});
