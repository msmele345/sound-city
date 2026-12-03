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

export const ownerKinds: SourceOwnerKind[] = [
  "venue",
  "artist",
  "promoter",
  "listing-platform",
  "ticketing",
];

export const sourceTypes: SourceType[] = [
  "official-venue-calendar",
  "artist-social",
  "resident-advisor",
  "ticketing",
  "other",
];

export const realParserStrategies: ParserStrategy[] = [
  "venue-calendar",
  "rss-event-feed",
  "artist-social",
  "resident-advisor",
];

export const trustLevels: TrustLevel[] = [
  "primary",
  "supporting",
  "experimental",
];

export const healthStatuses: HealthStatus[] = [
  "healthy",
  "degraded",
  "failing",
  "disabled",
];
