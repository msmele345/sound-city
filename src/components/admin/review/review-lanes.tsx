"use client";

import { useMemo, useState } from "react";

import { isPastEventDraft, sortLaneReviewItems } from "./format";
import { ReviewLanePanel } from "./review-lane-panel";
import {
  reviewLanes,
  type ApproveReviewItemOptions,
  type ReviewItemRecord,
  type ReviewStatusFilter,
} from "./types";

const statusFilters: ReviewStatusFilter[] = [
  "pending",
  "approved",
  "rejected",
  "all",
];

export function ReviewLanes({
  reviewItems,
  isRejectingExpired,
  onRejectExpired,
  onApprove,
  onReject,
  onUpdateDraft,
}: {
  reviewItems: ReviewItemRecord[];
  isRejectingExpired: boolean;
  onRejectExpired(): void;
  onApprove(id: string, options?: ApproveReviewItemOptions): void;
  onReject(id: string, reason: string, notes?: string): void;
  onUpdateDraft(id: string, draft: Record<string, unknown>): void;
}) {
  const [reviewStatusFilter, setReviewStatusFilter] =
    useState<ReviewStatusFilter>("pending");

  const reviewNow = useMemo(
    () => new Date(),
    // Re-evaluate cutoff whenever the review queue reloads.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [reviewItems],
  );
  const expiredPendingCount = useMemo(
    () =>
      reviewItems.filter(
        (item) => item.status === "pending" && isPastEventDraft(item, reviewNow),
      ).length,
    [reviewItems, reviewNow],
  );

  return (
    <section aria-label="Review lanes" className="border-b border-rule pb-6">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <span className="font-mono text-[0.68rem] uppercase tracking-[0.14em] text-ink-faint">
            Show:
          </span>
          {statusFilters.map((filter) => (
            <button
              key={filter}
              type="button"
              onClick={() => setReviewStatusFilter(filter)}
              className={`border px-2 py-1 font-mono text-[0.68rem] uppercase tracking-[0.14em] transition-colors ${
                reviewStatusFilter === filter
                  ? "border-signal text-signal"
                  : "border-rule text-ink-dim hover:text-signal"
              }`}
            >
              {filter}
            </button>
          ))}
        </div>
        {expiredPendingCount > 0 ? (
          <button
            type="button"
            disabled={isRejectingExpired}
            onClick={onRejectExpired}
            className="min-h-9 border border-rule px-3 py-1.5 font-mono text-label uppercase tracking-[0.14em] text-signal transition-colors duration-150 pointer-coarse:min-h-11 hover:bg-panel hover:text-ink disabled:opacity-40"
          >
            Reject expired ({expiredPendingCount})
          </button>
        ) : null}
      </div>
      <div className="grid gap-5 sm:grid-cols-2">
        {reviewLanes.map((lane) => {
          const allLaneItems = reviewItems.filter(
            (item) => item.lane === lane,
          );
          const filteredItems =
            reviewStatusFilter === "all"
              ? allLaneItems
              : allLaneItems.filter(
                  (item) => item.status === reviewStatusFilter,
                );
          const items = sortLaneReviewItems(lane, filteredItems, reviewNow);
          const pendingCount = allLaneItems.filter(
            (item) => item.status === "pending",
          ).length;
          return (
            <ReviewLanePanel
              key={lane}
              lane={lane}
              items={items}
              pendingCount={pendingCount}
              now={reviewNow}
              onApprove={onApprove}
              onReject={onReject}
              onUpdateDraft={onUpdateDraft}
            />
          );
        })}
      </div>
    </section>
  );
}
