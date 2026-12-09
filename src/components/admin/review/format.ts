import {
  formatChicagoDateTime,
  formatSourceDisplayName,
} from "@/components/ui/format";
import { isHttpUrl } from "@/lib/http-url";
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

export const reviewLaneLabels: Record<ReviewLane, string> = {
  "new-event": "New event",
  "proposed-update": "Proposed update",
  "possible-duplicate": "Possible duplicate",
  "stale-task": "Stale task",
  "source-health": "Source health",
};

export const reviewStatusLabels: Record<ReviewItemRecord["status"], string> = {
  pending: "Pending",
  approved: "Approved",
  rejected: "Rejected",
};

const draftFieldLabels: Record<string, string> = {
  title: "Title",
  venueSlug: "Venue",
  venueName: "Venue",
  artistSlugs: "Artists",
  startsAt: "Starts at",
  endsAt: "Ends at",
  styles: "Styles",
  ticketUrl: "Ticket link",
  sourceUrl: "Page link",
};

/** A draft key in words: known keys by table, others from camelCase. */
export function draftFieldLabel(key: string): string {
  const known = draftFieldLabels[key];
  if (known) return known;
  const words = key
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/[-_]+/g, " ")
    .toLowerCase();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

/** A draft value as text, or null when there is nothing to show. */
function formatDraftValue(value: unknown): string | null {
  if (value === null || value === undefined || value === "") return null;
  if (typeof value === "string") return value;
  if (typeof value === "number" || typeof value === "boolean") {
    return String(value);
  }
  if (Array.isArray(value)) {
    const parts = value
      .map((entry) => formatDraftValue(entry))
      .filter((entry): entry is string => entry !== null);
    return parts.length > 0 ? parts.join(", ") : null;
  }
  return JSON.stringify(value);
}

const chicagoTimeDraftKeys = new Set(["startsAt", "endsAt"]);

/** A draft field's value as text: times in Chicago, others as formatDraftValue. */
export function formatDraftField(key: string, value: unknown): string | null {
  if (chicagoTimeDraftKeys.has(key) && typeof value === "string") {
    return formatChicagoDateTime(value) ?? formatDraftValue(value);
  }
  return formatDraftValue(value);
}

export type EvidenceEntry =
  | { kind: "link"; label: string; url: string }
  | { kind: "text"; value: string };

/** Every source URL an item cites: http(s) ones as links, anything else as text. */
export function evidenceEntries(item: ReviewItemRecord): EvidenceEntry[] {
  return (item.evidence?.sourceUrls ?? []).map((url): EvidenceEntry =>
    isHttpUrl(url)
      ? { kind: "link", label: formatSourceDisplayName("", url) || url, url }
      : { kind: "text", value: url },
  );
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

export type FailedTargetName =
  | { kind: "linked"; label: string; url: string }
  | { kind: "unlinked"; label: string }
  | { kind: "removed"; label: string; id: string };

/**
 * How a run names a source target: its site name, linked to the full URL when
 * that is an http(s) URL, or its ID once the target has been removed.
 */
export function sourceTargetName(
  sourceTargetId: string,
  targets: SourceTargetRecord[],
): FailedTargetName {
  const target = targets.find((candidate) => candidate.id === sourceTargetId);
  if (!target) {
    return {
      kind: "removed",
      label: `Removed source target ${sourceTargetId}`,
      id: sourceTargetId,
    };
  }
  const label = formatSourceDisplayName("", target.url) || target.url;
  return isHttpUrl(target.url)
    ? { kind: "linked", label, url: target.url }
    : { kind: "unlinked", label };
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
