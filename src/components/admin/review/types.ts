export type RefreshRunRecord = {
  id: string;
  status: "pending" | "running" | "succeeded" | "failed" | "partial" | "skipped";
  startedAt: string | null;
  finishedAt: string | null;
  sourceTargetsChecked: number;
  sourceTargetsFailed: number;
  draftsCreated: number;
  updatesProposed: number;
  duplicatesFlagged: number;
  staleTasksCreated: number;
  errorSummary: string | null;
};

export type RefreshRunLogRecord = {
  id: string;
  runId: string;
  level: "info" | "warning" | "error";
  message: string;
  createdAt: string;
};

export type RefreshTargetOutcomeRecord = {
  sourceTargetId: string;
  status: "running" | "succeeded" | "failed" | "skipped" | "unchanged";
  errorDetails: { code: string | null; message: string } | null;
};

export type ReviewLane =
  | "new-event"
  | "proposed-update"
  | "possible-duplicate"
  | "stale-task"
  | "source-health";

export type ReviewItemRecord = {
  id: string;
  runId: string;
  lane: ReviewLane;
  status: "pending" | "approved" | "rejected";
  priority: number;
  confidence: number;
  normalizedDraft: Record<string, unknown>;
  fieldDiffs?: Record<string, { current: unknown; proposed: unknown }> | null;
  evidence?: { sourceUrls: string[]; excerpts: string[]; contentHashes: string[] };
  reviewedBy?: string | null;
  reviewedAt?: string | null;
  rejectionReason?: string | null;
  reviewNotes?: string | null;
  publishedEntityId?: string | null;
  publishedSourceId?: string | null;
};

export type RefreshRunSnapshot = {
  runs: RefreshRunRecord[];
  logsByRun: Record<string, RefreshRunLogRecord[]>;
  outcomesByRun: Record<string, RefreshTargetOutcomeRecord[]>;
  reviewItems: ReviewItemRecord[];
};

export type ReviewStatusFilter = "pending" | "approved" | "rejected" | "all";

export type ApproveReviewItemOptions = {
  acceptedFields?: string[];
  editedDraft?: Record<string, unknown>;
};

export const reviewLanes: ReviewLane[] = [
  "new-event",
  "proposed-update",
  "possible-duplicate",
  "stale-task",
  "source-health",
];
