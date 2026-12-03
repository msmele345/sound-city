import { isPastPublicStart } from "@/lib/public-events";
import type { CatalogReader } from "../catalog/catalog-store";
import { parseDevStaticTarget } from "./dev-parser";
import { externalFetcher } from "./external-fetcher";
import { deriveSourceTargetHealth } from "./health";
import type { RefreshStore } from "./refresh-store";
import { expirePastPendingReviewItems } from "./review-operations";
import { parseRssEventFeedTarget } from "./rss-event-feed-parser";
import type {
  CreateReviewItemInput,
  FetchFailureTelemetry,
  Fetcher,
  ParserCandidate,
  RefreshRunRecord,
  RefreshTargetOutcomeRecord,
  ReviewItemRecord,
  RunTrigger,
  RunStatus,
  SourceTargetRecord,
  UpdateReviewItemInput,
} from "./types";
import { parseVenueCalendarTarget } from "./venue-calendar-parser";

const defaultMaxRunAgeMs = 15 * 60 * 1000;
const defaultCityTimeZone = "America/Chicago";

async function resolveCityTimeZone(
  catalogStore: CatalogReader | undefined,
  cityId: string,
): Promise<string> {
  if (!catalogStore) {
    return defaultCityTimeZone;
  }
  const cities = await catalogStore.listCities();
  return (
    cities.find((city) => city.id === cityId)?.timeZone ?? defaultCityTimeZone
  );
}

const eventCandidateLanes = new Set<ParserCandidate["lane"]>([
  "new-event",
  "proposed-update",
  "possible-duplicate",
]);

function isPastEventCandidate(
  candidate: ParserCandidate,
  now: Date,
  timeZone: string,
): boolean {
  if (!eventCandidateLanes.has(candidate.lane)) {
    return false;
  }
  return isPastPublicStart(candidate.normalizedDraft.startsAt, now, timeZone);
}

type RunManualRefreshInput = {
  cityId: string;
  triggeredBy: string;
  now?: Date;
  fetcher?: Fetcher;
};

type TargetSelectionPolicy = (target: SourceTargetRecord) => boolean;

type RunRefreshInput = RunManualRefreshInput & {
  trigger: RunTrigger;
  targetSelection: TargetSelectionPolicy;
};

type RefreshRunResult = {
  run: RefreshRunRecord;
  reviewItems: ReviewItemRecord[];
};

type ReconciliationOptions = {
  now?: Date;
  maxRunAgeMs?: number;
};

type CandidateClassification = {
  kind: "created" | "updated" | "unchanged";
  item: ReviewItemRecord | null;
};

type Metrics = Pick<
  RefreshRunRecord,
  | "sourceTargetsChecked"
  | "sourceTargetsFailed"
  | "draftsCreated"
  | "updatesProposed"
  | "duplicatesFlagged"
  | "staleTasksCreated"
>;

const emptyMetrics: Metrics = {
  sourceTargetsChecked: 0,
  sourceTargetsFailed: 0,
  draftsCreated: 0,
  updatesProposed: 0,
  duplicatesFlagged: 0,
  staleTasksCreated: 0,
};

const allEnabledTargets: TargetSelectionPolicy = () => true;

const enabledDailyTargets: TargetSelectionPolicy = (target) =>
  target.refreshCadence === "daily";

function isoNow(date = new Date()) {
  return date.toISOString();
}

function storedTimestampMs(timestamp: string | null) {
  if (!timestamp) {
    return 0;
  }
  const hasTimeZone = /(?:Z|[+-]\d{2}:?\d{2})$/i.test(timestamp);
  return new Date(
    hasTimeZone ? timestamp : `${timestamp.replace(" ", "T")}Z`,
  ).getTime();
}

function errorMessage(error: unknown) {
  return error instanceof Error ? error.message : "Refresh failed";
}

export class RefreshLeaseConflictError extends Error {
  constructor(public readonly activeRunId: string) {
    super(`Refresh already active: ${activeRunId}`);
    this.name = "RefreshLeaseConflictError";
  }
}

function unsupportedParserMessage(target: SourceTargetRecord) {
  return `No parser is available for strategy: ${target.parserStrategy}`;
}

type RequestTelemetry = Pick<
  RefreshTargetOutcomeRecord,
  | "requestDurationMs"
  | "responseStatus"
  | "responseSizeBytes"
  | "retryCount"
  | "finalUrl"
>;

const emptyRequestTelemetry: RequestTelemetry = {
  requestDurationMs: null,
  responseStatus: null,
  responseSizeBytes: null,
  retryCount: 0,
  finalUrl: null,
};

function fetchFailureTelemetry(error: unknown): FetchFailureTelemetry {
  if (!error || typeof error !== "object" || !("fetchTelemetry" in error)) {
    return {};
  }
  const telemetry = error.fetchTelemetry;
  return telemetry && typeof telemetry === "object"
    ? (telemetry as FetchFailureTelemetry)
    : {};
}

function terminalStatus(
  outcomes: RefreshTargetOutcomeRecord[],
  hasRunError: boolean,
): RunStatus {
  if (outcomes.length === 0) {
    return hasRunError ? "failed" : "succeeded";
  }
  if (
    outcomes.every(
      (outcome) =>
        outcome.status === "succeeded" || outcome.status === "unchanged",
    )
  ) {
    return "succeeded";
  }
  if (outcomes.every((outcome) => outcome.status === "failed")) {
    return "failed";
  }
  return "partial";
}

function applyItemMetrics(metrics: Metrics, item: ReviewItemRecord) {
  switch (item.lane) {
    case "new-event":
      metrics.draftsCreated += 1;
      break;
    case "proposed-update":
      metrics.updatesProposed += 1;
      break;
    case "possible-duplicate":
      metrics.duplicatesFlagged += 1;
      break;
    case "stale-task":
      metrics.staleTasksCreated += 1;
      break;
    case "source-health":
      break;
  }
}

async function updateOperationalHealth(
  store: RefreshStore,
  sourceTargetId: string,
) {
  const outcomes = await store.listSourceTargetOutcomes(sourceTargetId);
  return deriveSourceTargetHealth(outcomes);
}

function toReviewItemInput(candidate: ParserCandidate): CreateReviewItemInput {
  const { sourceEventKey, materialContentHash, ...input } = candidate;
  void sourceEventKey;
  void materialContentHash;
  return input;
}

function toPendingReviewItemUpdate(
  input: CreateReviewItemInput,
): UpdateReviewItemInput {
  const { cityId, runId, sourceTargetId, ...update } = input;
  void cityId;
  void runId;
  void sourceTargetId;
  return update;
}

function fieldDiffs(
  current: Record<string, unknown>,
  proposed: Record<string, unknown>,
): Record<string, { current: unknown; proposed: unknown }> {
  return Object.fromEntries(
    [...new Set([...Object.keys(current), ...Object.keys(proposed)])]
      .sort()
      .filter(
        (field) =>
          JSON.stringify(current[field]) !== JSON.stringify(proposed[field]),
      )
      .map((field) => [
        field,
        {
          current: current[field] ?? null,
          proposed: proposed[field] ?? null,
        },
      ]),
  );
}

async function currentPublishedEventCandidate(
  catalogStore: CatalogReader | undefined,
  cityId: string,
  publishedEventId: string,
  fallback: Record<string, unknown>,
): Promise<Record<string, unknown>> {
  if (!catalogStore) {
    throw new Error(
      "Catalog access is required to create a published event update",
    );
  }
  const city = (await catalogStore.listCities()).find(
    (candidate) => candidate.id === cityId,
  );
  if (!city) {
    throw new Error(`City ${cityId} was not found in the catalog`);
  }
  const event = (await catalogStore.listEvents(city.slug)).find(
    (candidate) => candidate.id === publishedEventId,
  );
  if (!event) {
    throw new Error(`Published event ${publishedEventId} was not found`);
  }

  // Keep last-observed values for source-only material fields that the catalog
  // does not persist yet, then replace every field the published event owns.
  const current: Record<string, unknown> = {
    ...fallback,
    title: event.title,
    startsAt: event.startsAt,
    venueName: event.venue.name,
    styles: event.styles,
  };
  if ("artists" in fallback) {
    current.artists = event.artists.map((artist) => artist.name);
  }
  if ("lineup" in fallback) {
    current.lineup = event.artists.map((artist) => artist.name);
  }
  if ("ticketUrl" in fallback) {
    current.ticketUrl = event.source.url;
  }
  if ("canonicalUrl" in fallback) {
    current.canonicalUrl = event.source.url;
  }
  return current;
}

function toPublishedEventUpdateInput(
  candidate: ParserCandidate,
  publishedEventId: string,
  currentCandidate: Record<string, unknown>,
): CreateReviewItemInput {
  return {
    ...toReviewItemInput(candidate),
    lane: "proposed-update",
    targetEntityType: "event",
    targetEntityId: publishedEventId,
    fieldDiffs: fieldDiffs(currentCandidate, candidate.normalizedDraft),
  };
}

async function log(
  store: RefreshStore,
  runId: string,
  input: {
    sourceTargetId?: string | null;
    level: "info" | "warning" | "error";
    message: string;
    metadata?: Record<string, unknown> | null;
  },
) {
  await store.createRunLog({
    runId,
    sourceTargetId: input.sourceTargetId ?? null,
    level: input.level,
    message: input.message,
    metadata: input.metadata ?? null,
  });
}

async function createStaleTasksForPastEvents(
  store: RefreshStore,
  catalogStore: CatalogReader,
  runId: string,
  cityId: string,
  now: Date,
): Promise<ReviewItemRecord[]> {
  const cities = await catalogStore.listCities();
  const city = cities.find((c) => c.id === cityId);
  if (!city) {
    return [];
  }

  const fetchTimestamp = isoNow(now);
  const events = await catalogStore.listEvents(city.slug);
  const existingStaleEntityIds = new Set(
    (await store.listReviewItems(cityId))
      .filter((item) => item.lane === "stale-task" && item.targetEntityId)
      .map((item) => item.targetEntityId!),
  );

  const pastEvents = events.filter(
    (event) =>
      !existingStaleEntityIds.has(event.id) &&
      isPastPublicStart(event.startsAt, now, city.timeZone),
  );
  const items: ReviewItemRecord[] = [];

  for (const event of pastEvents) {
    const input: CreateReviewItemInput = {
      cityId,
      runId,
      sourceTargetId: null,
      lane: "stale-task",
      priority: 10,
      confidence: 100,
      confidenceReasons: ["startsAt is before current time"],
      targetEntityType: "event",
      targetEntityId: event.id,
      matchFingerprint: `stale:${event.id}`,
      normalizedDraft: {
        title: event.title,
        startsAt: event.startsAt,
        action: "review-past-event",
      },
      fieldDiffs: null,
      linkedDrafts: [],
      conflicts: {
        staleReason:
          "Past event remains in catalog; do not auto-delete or auto-archive.",
      },
      evidence: {
        sourceUrls: [event.source.url],
        excerpts: [`Catalog event ${event.id} startsAt ${event.startsAt}`],
        contentHashes: [`stale:${event.id}`],
      },
      parserVersion: "stale-detector@1",
      fetchTimestamp,
    };

    const item = await store.createReviewItem(input);
    items.push(item);
  }

  return items;
}

async function runRefresh(
  store: RefreshStore,
  input: RunRefreshInput,
  catalogStore?: CatalogReader,
): Promise<RefreshRunResult> {
  const startedAt = isoNow(input.now);
  const acquisition = await store.acquireRefreshLease({
    cityId: input.cityId,
    trigger: input.trigger,
    triggeredBy: input.triggeredBy,
    acquiredAt: startedAt,
  });
  if (!acquisition.acquired) {
    if (input.trigger === "manual") {
      throw new RefreshLeaseConflictError(acquisition.activeRunId);
    }

    const created = await store.createRefreshRun({
      cityId: input.cityId,
      trigger: input.trigger,
      triggeredBy: input.triggeredBy,
    });
    const skipped = await store.updateRefreshRun(created.id, {
      status: "skipped",
      blockedByRunId: acquisition.activeRunId,
      finishedAt: startedAt,
    });
    await log(store, skipped.id, {
      level: "info",
      message: "Refresh run skipped because another run is active",
      metadata: { activeRunId: acquisition.activeRunId },
    });
    return { run: skipped, reviewItems: [] };
  }

  const created = acquisition.run;
  try {
    return await executeRefresh(
      store,
      input,
      catalogStore,
      created,
      startedAt,
    );
  } finally {
    await store.releaseRefreshLease(input.cityId, created.id);
  }
}

async function executeRefresh(
  store: RefreshStore,
  input: RunRefreshInput,
  catalogStore: CatalogReader | undefined,
  created: RefreshRunRecord,
  startedAt: string,
): Promise<RefreshRunResult> {
  let metrics = { ...emptyMetrics };
  let errorSummary: string | null = null;
  const reviewItems: ReviewItemRecord[] = [];
  let run = await store.updateRefreshRun(created.id, {
    status: "running",
    startedAt,
  });

  await log(store, run.id, {
    level: "info",
    message: "Refresh run started",
    metadata: { cityId: input.cityId },
  });

  try {
    const runNow = input.now ?? new Date();
    const cityTimeZone = await resolveCityTimeZone(catalogStore, input.cityId);
    const targets = (await store.listSourceTargets(input.cityId)).filter(
      (target) => target.enabled && input.targetSelection(target),
    );

    for (const target of targets) {
      metrics.sourceTargetsChecked += 1;
      const targetNow = input.now ?? new Date();
      const fetchedAt = isoNow(targetNow);

      const outcome = await store.createRefreshTargetOutcome({
        runId: run.id,
        sourceTargetId: target.id,
        startedAt: fetchedAt,
      });
      let requestTelemetry = { ...emptyRequestTelemetry };
      let responseNotModified = false;
      let responseValidators: Pick<
        SourceTargetRecord,
        "etag" | "lastModified"
      > | null = null;
      let candidateCount = 0;
      let warningCount = 0;
      const targetClassificationCounts = {
        createdCount: 0,
        updatedCount: 0,
        unchangedCount: 0,
      };

      try {
        await store.updateSourceTarget(target.id, {
          lastFetchedAt: fetchedAt,
        });
        const fetcher: Fetcher = input.fetcher ?? externalFetcher;
        const recordingFetcher: Fetcher = async (
          url,
          validators,
          destinationPolicy,
        ) => {
          const isPrimaryRequest = url === target.url;
          const requestStartedAt = Date.now();
          try {
            const targetValidators =
              isPrimaryRequest
                ? {
                    ...(target.etag ? { etag: target.etag } : {}),
                    ...(target.lastModified
                      ? { lastModified: target.lastModified }
                      : {}),
                    ...validators,
                  }
                : validators;
            const result = await fetcher(
              url,
              targetValidators && Object.keys(targetValidators).length > 0
                ? targetValidators
                : undefined,
              destinationPolicy,
            );
            if (isPrimaryRequest) {
              requestTelemetry = {
                requestDurationMs:
                  result.durationMs ?? Date.now() - requestStartedAt,
                responseStatus: result.status,
                responseSizeBytes:
                  result.responseSizeBytes ??
                  new TextEncoder().encode(result.body).byteLength,
                retryCount: result.retryCount ?? 0,
                finalUrl: result.finalUrl ?? url,
              };
              responseNotModified = result.status === 304;
              responseValidators = {
                etag:
                  result.etag ??
                  (result.status === 304 ? target.etag ?? null : null),
                lastModified:
                  result.lastModified ??
                  (result.status === 304
                    ? target.lastModified ?? null
                    : null),
              };
            }
            return result;
          } catch (error) {
            if (isPrimaryRequest) {
              const failureTelemetry = fetchFailureTelemetry(error);
              requestTelemetry = {
                ...emptyRequestTelemetry,
                ...failureTelemetry,
                requestDurationMs:
                  failureTelemetry.requestDurationMs ??
                  Date.now() - requestStartedAt,
                finalUrl: failureTelemetry.finalUrl ?? url,
              };
            }
            throw error;
          }
        };
        let candidates: ParserCandidate[];

        if (target.parserStrategy === "dev-static") {
          candidates = parseDevStaticTarget(target, run.id, fetchedAt);
        } else if (target.parserStrategy === "venue-calendar") {
          candidates = await parseVenueCalendarTarget(
            target,
            run.id,
            fetchedAt,
            recordingFetcher,
          );
        } else if (target.parserStrategy === "rss-event-feed") {
          const owner = await store.getSourceOwner(target.ownerId);
          candidates = await parseRssEventFeedTarget(
            target,
            run.id,
            fetchedAt,
            recordingFetcher,
            { owner },
          );
        } else {
          throw new Error(unsupportedParserMessage(target));
        }
        warningCount = candidates.filter(
          (candidate) => candidate.lane === "source-health",
        ).length;
        const rawEventCandidateCount = candidates.length - warningCount;
        const activeCandidates = candidates.filter(
          (candidate) =>
            !isPastEventCandidate(candidate, targetNow, cityTimeZone),
        );
        candidateCount = activeCandidates.length - warningCount;

        const targetReviewItems: ReviewItemRecord[] = [];
        let warningUpdated = false;
        for (const candidate of activeCandidates) {
          const classification =
            await store.withSourceEventObservationTransaction<CandidateClassification>(
            target.id,
            candidate.sourceEventKey,
            async (transactionStore) => {
              const observation =
                await transactionStore.getSourceEventObservation(
                  target.id,
                  candidate.sourceEventKey,
                );
              if (
                observation?.materialContentHash ===
                candidate.materialContentHash
              ) {
                if (observation.latestReviewItemId) {
                  await transactionStore.updateReviewItem(
                    observation.latestReviewItemId,
                    {
                      evidence: candidate.evidence,
                      fetchTimestamp: candidate.fetchTimestamp,
                      parserVersion: candidate.parserVersion,
                    },
                  );
                }
                await transactionStore.updateSourceEventObservation(
                  observation.id,
                  {
                    matchFingerprint: candidate.matchFingerprint,
                    normalizedCandidate: candidate.normalizedDraft,
                    lastSeenAt: fetchedAt,
                    parserVersion: candidate.parserVersion,
                  },
                );
                return { kind: "unchanged", item: null };
              }
              if (observation) {
                const latestItem = observation.latestReviewItemId
                  ? await transactionStore.getReviewItem(
                      observation.latestReviewItemId,
                    )
                  : null;
                if (latestItem?.status === "pending") {
                  let reviewItemInput = toReviewItemInput(candidate);
                  if (
                    latestItem.lane === "proposed-update" &&
                    latestItem.targetEntityId
                  ) {
                    const currentCandidate =
                      await currentPublishedEventCandidate(
                        catalogStore,
                        input.cityId,
                        latestItem.targetEntityId,
                        observation.normalizedCandidate,
                      );
                    reviewItemInput = toPublishedEventUpdateInput(
                      candidate,
                      latestItem.targetEntityId,
                      currentCandidate,
                    );
                  }
                  await transactionStore.updateReviewItem(
                    latestItem.id,
                    toPendingReviewItemUpdate(reviewItemInput),
                  );
                  await transactionStore.updateSourceEventObservation(
                    observation.id,
                    {
                      matchFingerprint: candidate.matchFingerprint,
                      materialContentHash: candidate.materialContentHash,
                      normalizedCandidate: candidate.normalizedDraft,
                      lastSeenAt: fetchedAt,
                      lastChangedAt: fetchedAt,
                      publishedEventId:
                        latestItem.lane === "proposed-update"
                          ? latestItem.targetEntityId
                          : observation.publishedEventId,
                      parserVersion: candidate.parserVersion,
                    },
                  );
                  return { kind: "updated", item: null };
                }
                const publishedEventId =
                  observation.publishedEventId ?? latestItem?.publishedEntityId;
                if (
                  latestItem?.status === "approved" &&
                  (latestItem.lane === "new-event" ||
                    latestItem.lane === "proposed-update") &&
                  publishedEventId
                ) {
                  const currentCandidate = await currentPublishedEventCandidate(
                    catalogStore,
                    input.cityId,
                    publishedEventId,
                    observation.normalizedCandidate,
                  );
                  const proposedUpdate =
                    await transactionStore.createReviewItem(
                      toPublishedEventUpdateInput(
                        candidate,
                        publishedEventId,
                        currentCandidate,
                      ),
                    );
                  await transactionStore.updateSourceEventObservation(
                    observation.id,
                    {
                      matchFingerprint: candidate.matchFingerprint,
                      materialContentHash: candidate.materialContentHash,
                      normalizedCandidate: candidate.normalizedDraft,
                      lastSeenAt: fetchedAt,
                      lastChangedAt: fetchedAt,
                      latestReviewItemId: proposedUpdate.id,
                      publishedEventId,
                      parserVersion: candidate.parserVersion,
                    },
                  );
                  return { kind: "created", item: proposedUpdate };
                }
                if (latestItem?.status === "rejected") {
                  let reviewItemInput = toReviewItemInput(candidate);
                  const rejectedPublishedEventId =
                    observation.publishedEventId ??
                    (latestItem.lane === "proposed-update"
                      ? latestItem.targetEntityId
                      : null);
                  if (
                    latestItem.lane === "proposed-update" &&
                    rejectedPublishedEventId
                  ) {
                    const currentCandidate = await currentPublishedEventCandidate(
                      catalogStore,
                      input.cityId,
                      rejectedPublishedEventId,
                      observation.normalizedCandidate,
                    );
                    reviewItemInput = toPublishedEventUpdateInput(
                      candidate,
                      rejectedPublishedEventId,
                      currentCandidate,
                    );
                  }
                  if (
                    reviewItemInput.lane === "proposed-update" &&
                    Object.keys(reviewItemInput.fieldDiffs ?? {}).length === 0
                  ) {
                    await transactionStore.updateSourceEventObservation(
                      observation.id,
                      {
                        matchFingerprint: candidate.matchFingerprint,
                        materialContentHash: candidate.materialContentHash,
                        normalizedCandidate: candidate.normalizedDraft,
                        lastSeenAt: fetchedAt,
                        lastChangedAt: fetchedAt,
                        publishedEventId: rejectedPublishedEventId,
                        parserVersion: candidate.parserVersion,
                      },
                    );
                    return { kind: "updated", item: null };
                  }
                  const reopenedItem = await transactionStore.createReviewItem(
                    reviewItemInput,
                  );
                  await transactionStore.updateSourceEventObservation(
                    observation.id,
                    {
                      matchFingerprint: candidate.matchFingerprint,
                      materialContentHash: candidate.materialContentHash,
                      normalizedCandidate: candidate.normalizedDraft,
                      lastSeenAt: fetchedAt,
                      lastChangedAt: fetchedAt,
                      latestReviewItemId: reopenedItem.id,
                      publishedEventId: rejectedPublishedEventId,
                      parserVersion: candidate.parserVersion,
                    },
                  );
                  return { kind: "created", item: reopenedItem };
                }
                throw new Error(
                  `Material change handling is not implemented for source event ${candidate.sourceEventKey}`,
                );
              }

              const createdItem = await transactionStore.createReviewItem(
                toReviewItemInput(candidate),
              );
              await transactionStore.createSourceEventObservation({
                sourceTargetId: target.id,
                sourceEventKey: candidate.sourceEventKey,
                matchFingerprint: candidate.matchFingerprint,
                materialContentHash: candidate.materialContentHash,
                normalizedCandidate: candidate.normalizedDraft,
                seenAt: fetchedAt,
                latestReviewItemId: createdItem.id,
                publishedEventId: null,
                parserVersion: candidate.parserVersion,
              });
              return { kind: "created", item: createdItem };
            },
          );
          if (candidate.lane !== "source-health") {
            targetClassificationCounts[`${classification.kind}Count`] += 1;
          } else if (classification.kind === "updated") {
            warningUpdated = true;
          }
          const item = classification.item;
          if (!item) {
            continue;
          }
          reviewItems.push(item);
          targetReviewItems.push(item);
          applyItemMetrics(metrics, item);
        }

        if (rawEventCandidateCount === 0 && !responseNotModified) {
          throw new Error(
            "Source produced no reliably interpretable events",
          );
        }

        const duplicateCount = targetReviewItems.filter(
          (item) => item.lane === "possible-duplicate",
        ).length;
        if (duplicateCount > 0) {
          await store.incrementSourceTargetCounters(target.id, {
            duplicateCount,
          });
        }

        const targetUnchanged =
          responseNotModified ||
          (candidateCount > 0 &&
            targetClassificationCounts.unchangedCount === candidateCount) ||
          (candidateCount === 0 &&
            rawEventCandidateCount > 0 &&
            targetReviewItems.length === 0 &&
            !warningUpdated);

        await store.updateRefreshTargetOutcome(outcome.id, {
          status: targetUnchanged ? "unchanged" : "succeeded",
          finishedAt: isoNow(input.now),
          candidateCount,
          ...targetClassificationCounts,
          warningCount,
          ...requestTelemetry,
        });
        const health = await updateOperationalHealth(store, target.id);
        await store.updateSourceTarget(target.id, {
          healthStatus: health.status,
          lastSuccessfulRunAt: fetchedAt,
          ...(responseValidators ?? {}),
        });

        await log(store, run.id, {
          sourceTargetId: target.id,
          level: "info",
          message: `${target.parserStrategy} parser created ${targetReviewItems.length} review items`,
          metadata: { parserStrategy: target.parserStrategy },
        });
      } catch (error) {
        metrics.sourceTargetsFailed += 1;
        const message = errorMessage(error);
        errorSummary = errorSummary ? `${errorSummary}; ${message}` : message;

        await store.updateRefreshTargetOutcome(outcome.id, {
          status: "failed",
          finishedAt: isoNow(input.now),
          candidateCount,
          ...targetClassificationCounts,
          warningCount,
          errorDetails: { code: null, message },
          ...requestTelemetry,
        });

        const health = await updateOperationalHealth(store, target.id);
        await store.incrementSourceTargetCounters(target.id, {
          failureCount: 1,
        });
        await store.updateSourceTarget(target.id, {
          healthStatus: health.status,
          lastFailureAt: fetchedAt,
          lastFailureReason: message,
        });

        await log(store, run.id, {
          sourceTargetId: target.id,
          level: "error",
          message,
          metadata: { parserStrategy: target.parserStrategy },
        });
      }
    }

    if (targets.length === 0) {
      await log(store, run.id, {
        level: "warning",
        message: "No eligible source targets found",
      });
    }

    const { expiredItems } = await expirePastPendingReviewItems(
      store,
      catalogStore,
      input.cityId,
      "refresh-engine",
      { now: runNow },
    );
    if (expiredItems.length > 0) {
      await log(store, run.id, {
        level: "info",
        message: `Expired ${expiredItems.length} past pending review item(s)`,
      });
    }

    if (catalogStore) {
      const staleTasks = await createStaleTasksForPastEvents(
        store,
        catalogStore,
        run.id,
        input.cityId,
        runNow,
      );
      for (const item of staleTasks) {
        reviewItems.push(item);
        applyItemMetrics(metrics, item);
      }
      await log(store, run.id, {
        level: "info",
        message: `Stale detector created ${staleTasks.length} task(s)`,
      });
    }
  } catch (error) {
    metrics = {
      ...metrics,
      sourceTargetsFailed: Math.max(
        metrics.sourceTargetsFailed,
        metrics.sourceTargetsChecked,
      ),
    };
    errorSummary = errorMessage(error);
    await log(store, run.id, {
      level: "error",
      message: errorSummary,
    });
  } finally {
    const outcomes = await store.listRefreshTargetOutcomes(run.id);
    run = await store.updateRefreshRun(run.id, {
      status: terminalStatus(outcomes, errorSummary !== null),
      finishedAt: isoNow(),
      ...metrics,
      errorSummary,
    });
    await log(store, run.id, {
      level: run.status === "succeeded" ? "info" : "warning",
      message: "Refresh run completed",
      metadata: { status: run.status },
    });
  }

  return { run, reviewItems };
}

export function runManualRefresh(
  store: RefreshStore,
  input: RunManualRefreshInput,
  catalogStore?: CatalogReader,
): Promise<RefreshRunResult> {
  return runRefresh(
    store,
    { ...input, trigger: "manual", targetSelection: allEnabledTargets },
    catalogStore,
  );
}

export function runScheduledRefresh(
  store: RefreshStore,
  input: RunManualRefreshInput,
  catalogStore?: CatalogReader,
): Promise<RefreshRunResult> {
  return runRefresh(
    store,
    { ...input, trigger: "scheduled", targetSelection: enabledDailyTargets },
    catalogStore,
  );
}

export async function listRefreshRunsWithReconciliation(
  store: RefreshStore,
  cityId: string,
  options: ReconciliationOptions = {},
): Promise<RefreshRunRecord[]> {
  const now = options.now ?? new Date();
  const maxRunAgeMs = options.maxRunAgeMs ?? defaultMaxRunAgeMs;
  const [runs, lease] = await Promise.all([
    store.listRefreshRuns(cityId),
    store.getRefreshLease(cityId),
  ]);
  const reconciled = await Promise.all(
    runs.map(async (run) => {
      const ownsLease = lease?.activeRunId === run.id;
      const isInFlight = run.status === "pending" || run.status === "running";
      if (!isInFlight && !ownsLease) {
        return run;
      }
      if (run.status === "pending" && !ownsLease) {
        return run;
      }

      const activeSince = storedTimestampMs(
        ownsLease ? lease.acquiredAt : run.startedAt,
      );
      const isOrphaned =
        !activeSince || now.getTime() - activeSince > maxRunAgeMs;
      if (!isOrphaned) {
        return run;
      }

      if (!isInFlight) {
        try {
          await log(store, run.id, {
            level: "warning",
            message:
              "Orphaned refresh lease was released after terminal completion.",
          });
        } finally {
          await store.releaseRefreshLease(cityId, run.id);
        }
        return run;
      }

      const reconciliationMessage =
        "Refresh execution exceeded max duration and was reconciled.";
      const updated = await store.updateRefreshRun(run.id, {
        status: "failed",
        finishedAt: isoNow(now),
        errorSummary: reconciliationMessage,
      });
      try {
        await log(store, run.id, {
          level: "error",
          message: reconciliationMessage,
        });
      } finally {
        await store.releaseRefreshLease(cityId, run.id);
      }
      return updated;
    }),
  );

  return reconciled;
}
