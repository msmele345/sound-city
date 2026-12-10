import { createDb } from "../db/client";
import { createDrizzleRefreshStore } from "./drizzle-refresh-store";
import { createSeedRefreshStore } from "./store";
import type {
  AcquireRefreshLeaseInput,
  AcquireRefreshLeaseResult,
  CreateRefreshRunInput,
  CreateRefreshTargetOutcomeInput,
  CreateReviewItemInput,
  CreateSourceEventObservationInput,
  CreateSourceOwnerInput,
  CreateSourceTargetInput,
  RefreshLeaseRecord,
  RefreshRunLogRecord,
  RefreshRunRecord,
  RefreshTargetOutcomeRecord,
  ReviewDecisionRecord,
  ReviewItemRecord,
  ReviewLane,
  SourceEventObservationRecord,
  SourceOwnerRecord,
  SourceTargetCounterDelta,
  SourceTargetRecord,
  UpdateReviewItemInput,
  UpdateSourceEventObservationInput,
  UpdateSourceOwnerInput,
  UpdateSourceTargetInput,
} from "./types";

export type RefreshStore = {
  // ── Source Owners ────────────────────────────────────────────
  listSourceOwners(cityId: string): Promise<SourceOwnerRecord[]>;
  getSourceOwner(id: string): Promise<SourceOwnerRecord | null>;
  createSourceOwner(input: CreateSourceOwnerInput): Promise<SourceOwnerRecord>;
  updateSourceOwner(
    id: string,
    input: UpdateSourceOwnerInput,
  ): Promise<SourceOwnerRecord>;
  deleteSourceOwner(id: string): Promise<void>;

  // ── Source Targets ───────────────────────────────────────────
  listSourceTargets(cityId: string): Promise<SourceTargetRecord[]>;
  getSourceTarget(id: string): Promise<SourceTargetRecord | null>;
  createSourceTarget(
    input: CreateSourceTargetInput,
  ): Promise<SourceTargetRecord>;
  updateSourceTarget(
    id: string,
    input: UpdateSourceTargetInput,
  ): Promise<SourceTargetRecord>;
  deleteSourceTarget(id: string): Promise<void>;
  incrementSourceTargetCounters(
    id: string,
    delta: SourceTargetCounterDelta,
  ): Promise<SourceTargetRecord>;

  // ── Refresh Runs ─────────────────────────────────────────────
  listRefreshRuns(cityId: string): Promise<RefreshRunRecord[]>;
  getRefreshRun(id: string): Promise<RefreshRunRecord | null>;
  createRefreshRun(input: CreateRefreshRunInput): Promise<RefreshRunRecord>;
  updateRefreshRun(
    id: string,
    updates: Partial<RefreshRunRecord>,
  ): Promise<RefreshRunRecord>;
  acquireRefreshLease(
    input: AcquireRefreshLeaseInput,
  ): Promise<AcquireRefreshLeaseResult>;
  getRefreshLease(cityId: string): Promise<RefreshLeaseRecord | null>;
  releaseRefreshLease(cityId: string, runId: string): Promise<void>;

  // ── Refresh Target Outcomes ─────────────────────────────────
  listRefreshTargetOutcomes(
    runId: string,
  ): Promise<RefreshTargetOutcomeRecord[]>;
  /** Every requested run is a key; one read no matter how many runs. */
  listRefreshTargetOutcomesByRun(
    runIds: readonly string[],
  ): Promise<Record<string, RefreshTargetOutcomeRecord[]>>;
  listSourceTargetOutcomes(
    sourceTargetId: string,
  ): Promise<RefreshTargetOutcomeRecord[]>;
  createRefreshTargetOutcome(
    input: CreateRefreshTargetOutcomeInput,
  ): Promise<RefreshTargetOutcomeRecord>;
  updateRefreshTargetOutcome(
    id: string,
    updates: Partial<RefreshTargetOutcomeRecord>,
  ): Promise<RefreshTargetOutcomeRecord>;

  // ── Run Logs ─────────────────────────────────────────────────
  listRunLogs(runId: string): Promise<RefreshRunLogRecord[]>;
  /** Every requested run is a key; one read no matter how many runs. */
  listRunLogsByRun(
    runIds: readonly string[],
  ): Promise<Record<string, RefreshRunLogRecord[]>>;
  createRunLog(log: Omit<RefreshRunLogRecord, "id" | "createdAt">): Promise<RefreshRunLogRecord>;

  // ── Review Items ─────────────────────────────────────────────
  listReviewItems(
    cityId: string,
    lane?: ReviewLane,
  ): Promise<ReviewItemRecord[]>;
  getReviewItem(id: string): Promise<ReviewItemRecord | null>;
  createReviewItem(input: CreateReviewItemInput): Promise<ReviewItemRecord>;
  updateReviewItem(
    id: string,
    input: UpdateReviewItemInput,
  ): Promise<ReviewItemRecord>;

  // ── Source Event Observations ────────────────────────────────
  getSourceEventObservation(
    sourceTargetId: string,
    sourceEventKey: string,
  ): Promise<SourceEventObservationRecord | null>;
  createSourceEventObservation(
    input: CreateSourceEventObservationInput,
  ): Promise<SourceEventObservationRecord>;
  updateSourceEventObservation(
    id: string,
    input: UpdateSourceEventObservationInput,
  ): Promise<SourceEventObservationRecord>;
  /**
   * Serializes classification for one source event and commits its observation
   * and review-item writes atomically.
   */
  withSourceEventObservationTransaction<T>(
    sourceTargetId: string,
    sourceEventKey: string,
    fn: (store: RefreshStore) => Promise<T>,
  ): Promise<T>;

  // ── Decision History ─────────────────────────────────────────
  listDecisionHistory(reviewItemId: string): Promise<ReviewDecisionRecord[]>;
  createDecisionHistory(
    decision: Omit<ReviewDecisionRecord, "id" | "createdAt">,
  ): Promise<ReviewDecisionRecord>;

  // ── Transaction ──────────────────────────────────────────────
  withTransaction<T>(fn: (store: RefreshStore) => Promise<T>): Promise<T>;
};

let fallbackStore: RefreshStore | null = null;
let databaseStore: RefreshStore | null = null;

/**
 * Returns the Drizzle-backed refresh store when `DATABASE_URL` is set and an
 * in-memory seed store otherwise, mirroring `getCatalogStore`. The seed store
 * keeps refresh admin usable in local dev and tests without a database.
 */
export function getRefreshStore(): RefreshStore {
  if (process.env.DATABASE_URL) {
    databaseStore ??= createDrizzleRefreshStore(createDb());
    return databaseStore;
  }

  fallbackStore ??= createSeedRefreshStore();
  return fallbackStore;
}
