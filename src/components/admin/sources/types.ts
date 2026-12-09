export type SourceOwnerKind =
  | "listing-platform"
  | "venue"
  | "artist"
  | "promoter"
  | "ticketing";

export type SourceType =
  | "resident-advisor"
  | "official-venue-calendar"
  | "artist-social"
  | "ticketing"
  | "other";

export type ParserStrategy =
  | "venue-calendar"
  | "rss-event-feed"
  | "artist-social"
  | "resident-advisor"
  | "dev-static";

export type TrustLevel = "primary" | "supporting" | "experimental";

export type HealthStatus = "healthy" | "degraded" | "failing" | "disabled";

export type SourceOwnerRecord = {
  id: string;
  cityId: string;
  name: string;
  slug: string;
  kind: SourceOwnerKind;
  notes: string;
};

export type SourceTargetRecord = {
  id: string;
  ownerId: string;
  cityId: string;
  url: string;
  sourceType: SourceType;
  parserStrategy: ParserStrategy;
  trustLevel: TrustLevel;
  enabled: boolean;
  confidenceAdjustment: number;
  healthStatus: HealthStatus;
  failureCount: number;
  rejectionCount: number;
  duplicateCount: number;
  refreshCadence: string;
  lastFetchedAt: string | null;
  lastSuccessfulRunAt: string | null;
  lastFailureAt: string | null;
  lastFailureReason: string | null;
  notes: string;
};

export type SourceTargetHealthSummary = {
  status: Exclude<HealthStatus, "disabled">;
  consecutiveFailures: number;
  consecutiveSuccesses: number;
  warning: string | null;
};

export type SourceSnapshot = {
  owners: SourceOwnerRecord[];
  targets: SourceTargetRecord[];
  healthByTarget: Record<string, SourceTargetHealthSummary>;
};

export type SourceEntity = "sourceOwner" | "sourceTarget";

export type CreateSourceOwnerInput = {
  cityId: string;
  name: string;
  slug: string;
  kind: string;
  notes: string;
};

export type CreateSourceTargetInput = {
  cityId: string;
  ownerId: string;
  url: string;
  sourceType: string;
  parserStrategy: string;
  trustLevel: string;
  enabled: boolean;
  confidenceAdjustment: number;
  healthStatus: HealthStatus;
  refreshCadence: string;
  notes: string;
};

export type UpdateSourceTargetInput = {
  url: string;
  sourceType: string;
  parserStrategy: string;
  trustLevel: string;
  healthStatus: string;
  confidenceAdjustment: number;
  refreshCadence: string;
  notes: string;
};

export const cityId = "city_chicago";

type Option<Value extends string> = { value: Value; label: string };

export type RefreshCadence = "manual" | "daily";

export const ownerKindOptions: readonly Option<SourceOwnerKind>[] = [
  { value: "venue", label: "Venue" },
  { value: "artist", label: "Artist" },
  { value: "promoter", label: "Promoter" },
  { value: "listing-platform", label: "Listing platform" },
  { value: "ticketing", label: "Ticketing" },
];

export const sourceTypeOptions: readonly Option<SourceType>[] = [
  { value: "official-venue-calendar", label: "Official venue calendar" },
  { value: "artist-social", label: "Artist social" },
  { value: "resident-advisor", label: "Resident Advisor" },
  { value: "ticketing", label: "Ticketing" },
  { value: "other", label: "Other" },
];

export const parserStrategyOptions: readonly Option<ParserStrategy>[] = [
  { value: "venue-calendar", label: "Venue calendar" },
  { value: "rss-event-feed", label: "RSS event feed" },
  { value: "artist-social", label: "Artist social" },
  { value: "resident-advisor", label: "Resident Advisor" },
  { value: "dev-static", label: "Dev static" },
];

export const trustLevelOptions: readonly Option<TrustLevel>[] = [
  { value: "primary", label: "Primary" },
  { value: "supporting", label: "Supporting" },
  { value: "experimental", label: "Experimental" },
];

export const refreshCadenceOptions: readonly Option<RefreshCadence>[] = [
  { value: "manual", label: "Manual" },
  { value: "daily", label: "Daily" },
];

export const healthStatusOptions: readonly Option<HealthStatus>[] = [
  { value: "healthy", label: "Healthy" },
  { value: "degraded", label: "Degraded" },
  { value: "failing", label: "Failing" },
  { value: "disabled", label: "Disabled" },
];

/** The parser strategies a maintainer may pick; dev-static only in local/test. */
export function offeredParserStrategies(allowDevParser: boolean) {
  return parserStrategyOptions.filter(
    (option) => allowDevParser || option.value !== "dev-static",
  );
}

/**
 * The options plus the record's current value when they lack it, so a saved
 * value the form no longer offers stays selectable and is kept on save. The
 * extra option takes its label from `known`, or is the raw value.
 */
export function withCurrentOption(
  options: readonly Option<string>[],
  current: string | undefined,
  known: readonly Option<string>[] = options,
): readonly Option<string>[] {
  if (current === undefined || options.some((option) => option.value === current)) {
    return options;
  }
  const label = known.find((option) => option.value === current)?.label ?? current;
  return [...options, { value: current, label }];
}
