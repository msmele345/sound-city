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

export const reviewStatusParam = "status";

export const reviewStatusFilters = [
  { value: "pending", label: "Pending", empty: "No pending items in this lane." },
  { value: "approved", label: "Approved", empty: "No approved items in this lane." },
  { value: "rejected", label: "Rejected", empty: "No rejected items in this lane." },
  { value: "all", label: "All", empty: "No items in this lane yet." },
] as const;

export type ReviewStatusFilter = (typeof reviewStatusFilters)[number]["value"];

/** What a maintainer asks of one review item. */
export type ReviewItemRequest =
  | { kind: "approve" }
  | { kind: "accept-selected"; acceptedFields: string[] }
  | { kind: "approve-with-edits"; editedDraft: Record<string, unknown> }
  | { kind: "save-draft"; normalizedDraft: Record<string, unknown> }
  | { kind: "reject"; reason: string; notes?: string };

export type ReviewItemAction = ReviewItemRequest["kind"];

/** Sends a request for one item. Resolves true once the change has landed. */
export type ActOnReviewItem = (
  itemId: string,
  request: ReviewItemRequest,
) => Promise<boolean>;

export const reviewLanes: ReviewLane[] = [
  "new-event",
  "proposed-update",
  "possible-duplicate",
  "stale-task",
  "source-health",
];
