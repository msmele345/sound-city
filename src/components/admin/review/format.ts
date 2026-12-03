import { isPastPublicStart, isUpcomingPublicStart } from "@/lib/public-events";

import type { SourceTargetRecord } from "../sources/types";
import type {
  RefreshRunRecord,
  RefreshTargetOutcomeRecord,
  ReviewItemRecord,
  ReviewLane,
} from "./types";

const chicagoTimeZone = "America/Chicago";

const eventReviewLanes = new Set<ReviewLane>([
  "new-event",
  "proposed-update",
  "possible-duplicate",
]);

const reviewDateFormatter = new Intl.DateTimeFormat("en-US", {
  weekday: "short",
  month: "short",
  day: "numeric",
  year: "numeric",
  timeZone: chicagoTimeZone,
});

const reviewTimeFormatter = new Intl.DateTimeFormat("en-US", {
  hour: "numeric",
  minute: "2-digit",
  timeZone: chicagoTimeZone,
});

export function labelFromKebab(value: string) {
  return value.replaceAll("-", " ");
}

export function draftTitle(item: ReviewItemRecord) {
  const title = item.normalizedDraft.title;
  return typeof title === "string" && title.trim() ? title : "Untitled draft";
}

export function draftStartsAt(item: ReviewItemRecord): string | null {
  const value = item.normalizedDraft.startsAt;
  return typeof value === "string" && value.trim() ? value : null;
}

export function isEventReviewLane(lane: ReviewLane): boolean {
  return eventReviewLanes.has(lane);
}

export function isPastEventDraft(item: ReviewItemRecord, now: Date): boolean {
  if (!isEventReviewLane(item.lane)) {
    return false;
  }
  return isPastPublicStart(item.normalizedDraft.startsAt, now, chicagoTimeZone);
}

export function formatReviewEventStart(startsAt: string): string | null {
  const timestamp = Date.parse(startsAt);
  if (!Number.isFinite(timestamp)) {
    return null;
  }
  const date = new Date(timestamp);
  return `${reviewDateFormatter.format(date)} / ${reviewTimeFormatter.format(date)}`;
}

export function sortLaneReviewItems(
  lane: ReviewLane,
  items: ReviewItemRecord[],
  now: Date,
): ReviewItemRecord[] {
  if (!isEventReviewLane(lane)) {
    return items;
  }

  const rank = (item: ReviewItemRecord): [number, number] => {
    const startsAt = draftStartsAt(item);
    const timestamp = startsAt ? Date.parse(startsAt) : Number.NaN;
    if (!Number.isFinite(timestamp)) {
      return [1, 0];
    }
    if (isUpcomingPublicStart(startsAt!, now, chicagoTimeZone)) {
      return [0, timestamp];
    }
    return [2, -timestamp];
  };

  return [...items].sort((left, right) => {
    const [leftGroup, leftKey] = rank(left);
    const [rightGroup, rightKey] = rank(right);
    if (leftGroup !== rightGroup) {
      return leftGroup - rightGroup;
    }
    return leftKey - rightKey;
  });
}

export function metricLine(run: RefreshRunRecord) {
  return [
    `${run.sourceTargetsChecked} target`,
    `${run.draftsCreated} new`,
    `${run.updatesProposed} update`,
    `${run.duplicatesFlagged} dupe`,
    `${run.staleTasksCreated} stale`,
  ].join(" / ");
}

export function sourceResultSummary(
  outcomes: RefreshTargetOutcomeRecord[],
) {
  if (outcomes.length === 0) return null;

  const succeeded = outcomes.filter(
    (outcome) =>
      outcome.status === "succeeded" || outcome.status === "unchanged",
  ).length;
  return `${succeeded} of ${outcomes.length} sources succeeded`;
}

export function sourceTargetLabel(
  sourceTargetId: string,
  targets: SourceTargetRecord[],
) {
  return (
    targets.find((target) => target.id === sourceTargetId)?.url ??
    sourceTargetId
  );
}

export function healthMetrics(
  runs: RefreshRunRecord[],
  items: ReviewItemRecord[],
  targets: SourceTargetRecord[],
) {
  const enabledTargets = targets.filter((target) => target.enabled).length;
  const lastRun = runs[0];
  const coverage = lastRun
    ? `${lastRun.sourceTargetsChecked}/${enabledTargets}`
    : "—";
  const decided = items.filter(
    (item) => item.status === "approved" || item.status === "rejected",
  );
  const approved = decided.filter((item) => item.status === "approved").length;
  const approvalRate =
    decided.length > 0
      ? `${Math.round((approved / decided.length) * 100)}%`
      : "—";
  return { coverage, approvalRate };
}
