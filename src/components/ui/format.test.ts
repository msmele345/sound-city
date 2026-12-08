import { launchCatalogData } from "@/server/catalog/launch-data";

import {
  formatAdminChange,
  formatChicagoDateTime,
  formatEventDate,
  formatEventTime,
  formatRefreshResult,
  formatRefreshRunStatus,
  formatRefreshRunTime,
  formatSignalCategory,
  formatSourceDisplayName,
  formatVerifiedDate,
  formatVerifiedTrustDate,
} from "./format";

describe("dashboard formatters", () => {
  it("formats event dates in the Chicago time zone", () => {
    expect(formatEventDate("2026-05-22T02:00:00.000Z")).toBe("Thu, May 21");
    expect(formatEventDate("2026-01-15T05:00:00.000Z")).toBe("Wed, Jan 14");
  });

  it("formats event times in the Chicago time zone", () => {
    expect(formatEventTime("2026-05-22T02:00:00.000Z")).toBe("9:00 PM");
    expect(formatEventTime("2026-01-15T05:00:00.000Z")).toBe("11:00 PM");
  });

  it("formats admin start times in Chicago with the year, in either season", () => {
    expect(formatChicagoDateTime("2026-05-22T02:00:00.000Z")).toBe(
      "Thu, May 21, 2026 / 9:00 PM",
    );
    expect(formatChicagoDateTime("2026-05-22 02:00:00+00")).toBe(
      "Thu, May 21, 2026 / 9:00 PM",
    );
    expect(formatChicagoDateTime("2026-01-15T05:00:00.000Z")).toBe(
      "Wed, Jan 14, 2026 / 11:00 PM",
    );
  });

  it("gives no admin start time for a value that is not a time", () => {
    expect(formatChicagoDateTime("not a time")).toBeNull();
  });

  it("formats a date-only verified timestamp as that calendar day", () => {
    expect(formatVerifiedDate("2026-05-15")).toBe("May 15, 2026");
  });

  it("drops the verified year only when it is the current year", () => {
    const now = new Date(2026, 10, 21);
    expect(formatVerifiedTrustDate("2026-05-15", now)).toBe("May 15");
    expect(formatVerifiedTrustDate("2024-05-15", now)).toBe("May 15, 2024");
  });

  it("shows a short site name for the source titles in the catalog", () => {
    const expected = new Map([
      ["Metro Chicago smartbar venue page", "Metro"],
      ["Spybar Chicago about page", "Spybar"],
      ["Podlasie Club about page", "Podlasie Club"],
      ["Family Matters feat. Posthuman Resident Advisor listing", "Resident Advisor"],
      ["Lemtom at Spybar Resident Advisor listing", "Resident Advisor"],
      ["Jeremy Olander Open-to-Close Resident Advisor listing", "Resident Advisor"],
    ]);
    const titles = new Set([
      ...launchCatalogData.venues.map((venue) => venue.source.title),
      ...launchCatalogData.artists.map((artist) => artist.source.title),
      ...launchCatalogData.events.map((event) => event.source.title),
    ]);

    expect([...titles].sort()).toEqual([...expected.keys()].sort());
    for (const title of titles) {
      expect(formatSourceDisplayName(title)).toBe(expected.get(title));
    }
  });

  it("names a blank title from its site, or nothing when the url is unusable", () => {
    expect(formatSourceDisplayName("   ", "https://www.example.com/events/1")).toBe(
      "example.com",
    );
    expect(formatSourceDisplayName("  ", "javascript:alert(1)")).toBe("");
    expect(formatSourceDisplayName("")).toBe("");
  });

  it("drops a trailing city the way other source names lose Chicago", () => {
    expect(formatSourceDisplayName("Smart Bar Chicago")).toBe("Smart Bar");
    expect(formatSourceDisplayName("Spybar Chicago about page")).toBe("Spybar");
  });

  it("keeps a meaningful name when a calendar suffix would leave only one word", () => {
    expect(formatSourceDisplayName("Venue calendar")).toBe("Venue calendar");
    expect(formatSourceDisplayName("Fixture Warehouse calendar")).toBe("Fixture Warehouse");
  });

  it("strips a review-source prefix and names a raw url by its site", () => {
    expect(formatSourceDisplayName("Review source: https://ra.co/events/2403087")).toBe(
      "Resident Advisor",
    );
    expect(
      formatSourceDisplayName("Review source: https://www.metrochicago.com/venue/smartbar/"),
    ).toBe("Metro");
    expect(formatSourceDisplayName("https://www.example.com/events/1")).toBe("example.com");
  });

  it("formats signal categories as their current labels", () => {
    expect(formatSignalCategory("sound")).toBe("sound");
    expect(formatSignalCategory("crowd")).toBe("crowd");
    expect(formatSignalCategory("room")).toBe("room");
    expect(formatSignalCategory("door")).toBe("door");
    expect(formatSignalCategory("layout")).toBe("layout");
  });
});

describe("admin feedback copy", () => {
  it("names the record and the action for each admin change", () => {
    expect(formatAdminChange("venue", "save")).toEqual({
      pending: "Saving venue",
      done: "Venue saved",
      failed: "Venue could not be saved",
    });
    expect(formatAdminChange("artistLink", "delete")).toEqual({
      pending: "Deleting artist link",
      done: "Artist link deleted",
      failed: "Artist link could not be deleted",
    });
    expect(formatAdminChange("venueSignal", "save").done).toBe("Venue signal saved");
    expect(formatAdminChange("sourceTarget", "save").done).toBe("Source target saved");
    expect(formatAdminChange("sourceOwner", "delete").done).toBe("Source owner deleted");
    expect(formatAdminChange("sourceTarget", "enable")).toEqual({
      pending: "Enabling source target",
      done: "Source target enabled",
      failed: "Source target could not be enabled",
    });
    expect(formatAdminChange("sourceTarget", "disable").done).toBe(
      "Source target disabled",
    );
    expect(formatAdminChange("reviewItem", "approve")).toEqual({
      pending: "Approving review item",
      done: "Review item approved",
      failed: "Review item could not be approved",
    });
    expect(formatAdminChange("reviewItem", "reject")).toEqual({
      pending: "Rejecting review item",
      done: "Review item rejected",
      failed: "Review item could not be rejected",
    });
  });

  it("reads refresh results as plain outcomes, with failures marked as errors", () => {
    expect(formatRefreshResult("succeeded")).toEqual({
      message: "Refresh succeeded",
      failed: false,
    });
    expect(formatRefreshResult("partial")).toEqual({
      message: "Refresh partly succeeded. Some source targets failed.",
      failed: false,
    });
    expect(formatRefreshResult("skipped")).toEqual({
      message: "Refresh skipped because another run is active",
      failed: false,
    });
    expect(formatRefreshResult("failed")).toEqual({
      message: "Refresh failed",
      failed: true,
    });
  });

  it("names each refresh run status in plain words", () => {
    expect(formatRefreshRunStatus("pending")).toBe("Not started");
    expect(formatRefreshRunStatus("running")).toBe("Running");
    expect(formatRefreshRunStatus("succeeded")).toBe("Succeeded");
    expect(formatRefreshRunStatus("partial")).toBe("Partly succeeded");
    expect(formatRefreshRunStatus("failed")).toBe("Failed");
    expect(formatRefreshRunStatus("skipped")).toBe("Skipped");
  });

  it("dates a finished refresh run by when it finished, in Chicago", () => {
    expect(
      formatRefreshRunTime({
        startedAt: "2026-06-12T10:00:00.000Z",
        finishedAt: "2026-06-12T10:00:01.000Z",
      }),
    ).toBe("Finished Fri, Jun 12, 2026 / 5:00 AM");
    expect(
      formatRefreshRunTime({
        startedAt: "2026-01-15T04:59:00.000Z",
        finishedAt: "2026-01-15T05:00:00.000Z",
      }),
    ).toBe("Finished Wed, Jan 14, 2026 / 11:00 PM");
  });

  it("says when a refresh run has not finished or not started", () => {
    expect(
      formatRefreshRunTime({
        startedAt: "2026-06-12T10:00:00.000Z",
        finishedAt: null,
      }),
    ).toBe("Started Fri, Jun 12, 2026 / 5:00 AM, not finished");
    expect(formatRefreshRunTime({ startedAt: null, finishedAt: null })).toBe(
      "Not started yet",
    );
    expect(formatRefreshRunTime({ startedAt: "not a time", finishedAt: null })).toBe(
      "Not started yet",
    );
  });
});
