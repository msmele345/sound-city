"use client";

import { useMemo } from "react";

import { Button } from "@/components/ui/button";
import { SegmentedControl } from "@/components/ui/segmented-control";

import { useQueryChoice } from "../use-query-choice";
import { keepFocusAfterFailure } from "./action-focus";
import { isPastEventDraft, sortLaneReviewItems } from "./format";
import { ReviewLanePanel } from "./review-lane-panel";
import {
  reviewLanes,
  type ActOnReviewItem,
  type ReviewItemAction,
  reviewStatusFilters,
  reviewStatusParam,
  type ReviewItemRecord,
} from "./types";

export function ReviewLanes({
  reviewItems,
  isRejectingExpired,
  onRejectExpired,
  itemActions,
  onAct,
}: {
  reviewItems: ReviewItemRecord[];
  isRejectingExpired: boolean;
  onRejectExpired(): Promise<boolean> | void;
  itemActions: Record<string, ReviewItemAction>;
  onAct: ActOnReviewItem;
}) {
  const [reviewStatusFilter, setReviewStatusFilter] = useQueryChoice(
    reviewStatusParam,
    reviewStatusFilters,
    "pending",
  );
  const emptyCopy = reviewStatusFilters.find(
    ({ value }) => value === reviewStatusFilter,
  )!.empty;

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
        <SegmentedControl
          label="Show"
          name="review-status"
          value={reviewStatusFilter}
          options={reviewStatusFilters}
          onChange={setReviewStatusFilter}
        />
        {expiredPendingCount > 0 ? (
          <Button
            disabled={isRejectingExpired}
            onClick={async (event) => {
              const button = event.currentTarget;
              const ok = await onRejectExpired();
              if (ok === false) keepFocusAfterFailure(button);
            }}
          >
            {isRejectingExpired
              ? "Rejecting…"
              : `Reject expired (${expiredPendingCount})`}
          </Button>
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
              emptyCopy={emptyCopy}
              now={reviewNow}
              itemActions={itemActions}
              onAct={onAct}
            />
          );
        })}
      </div>
    </section>
  );
}
