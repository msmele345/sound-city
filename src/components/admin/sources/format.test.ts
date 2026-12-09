import {
  cadenceLabel,
  formatSourceTargetUrl,
  healthStatusLabel,
  ownerKindLabel,
  parserStrategyLabel,
  trustLevelLabel,
} from "./format";

describe("formatSourceTargetUrl", () => {
  it("formats valid HTTP/HTTPS URLs cleanly without protocol or www", () => {
    expect(formatSourceTargetUrl("https://www.smartbarchicago.com/calendar/")).toBe(
      "smartbarchicago.com/calendar",
    );
    expect(formatSourceTargetUrl("http://ra.co/events/us/chicago")).toBe(
      "ra.co/events/us/chicago",
    );
    expect(formatSourceTargetUrl("https://example.com/")).toBe("example.com");
  });

  it("preserves non-default ports, path case, query strings, and hashes", () => {
    expect(
      formatSourceTargetUrl("https://feeds.example.com:8443/Events/Feed?city=Chicago#live"),
    ).toBe("feeds.example.com:8443/Events/Feed?city=Chicago#live");
  });

  it("returns null for non-HTTP(S) or invalid URLs", () => {
    expect(formatSourceTargetUrl("javascript:alert(1)")).toBeNull();
    expect(formatSourceTargetUrl("ftp://example.com/events")).toBeNull();
    expect(formatSourceTargetUrl("dev-static://fixtures/chicago")).toBeNull();
    expect(formatSourceTargetUrl("not a url")).toBeNull();
  });
});

describe("source owner and source target label helpers", () => {
  it("formats known owner kinds, parser strategies, trust levels, cadences, and health", () => {
    expect(ownerKindLabel("listing-platform")).toBe("Listing platform");
    expect(ownerKindLabel("venue")).toBe("Venue");
    expect(parserStrategyLabel("rss-event-feed")).toBe("RSS event feed");
    expect(parserStrategyLabel("resident-advisor")).toBe("Resident Advisor");
    expect(trustLevelLabel("primary")).toBe("Primary");
    expect(cadenceLabel("daily")).toBe("Daily");
    expect(cadenceLabel("manual")).toBe("Manual");
    expect(healthStatusLabel("degraded")).toBe("Degraded");
    expect(healthStatusLabel("failing")).toBe("Failing");
  });

  it("returns unknown or custom values verbatim", () => {
    expect(cadenceLabel("weekly")).toBe("weekly");
    expect(ownerKindLabel("collective")).toBe("collective");
    expect(parserStrategyLabel("custom-parser")).toBe("custom-parser");
  });
});
