"use client";

import { useState } from "react";

import { Button } from "@/components/ui/button";
import { formatChicagoDateTime } from "@/components/ui/format";

import {
  draftStartsAt,
  draftTitle,
  formatReviewEventStart,
  isPastEventDraft,
  reviewLaneLabels,
  reviewStatusLabels,
} from "./format";
import { RejectButton } from "./reject-form";
import { ReviewItemDetail } from "./review-item-detail";
import type {
  ActOnReviewItem,
  ReviewItemAction,
  ReviewItemRecord,
  ReviewLane,
} from "./types";

function ReviewHistory({ item }: { item: ReviewItemRecord }) {
  const reviewedAt = item.reviewedAt
    ? formatChicagoDateTime(item.reviewedAt)
    : null;
  return (
    <>
      <p className="font-mono text-label uppercase tracking-[0.14em] text-ink-faint">
        {reviewStatusLabels[item.status]} / {item.confidence}% confidence
        {reviewedAt ? ` / Reviewed ${reviewedAt}` : ""}
      </p>
      {item.rejectionReason ? (
        <p className="mt-1 break-words text-meta text-ink-dim">
          <span className="mr-2 font-mono text-label uppercase tracking-[0.14em] text-ink-faint">
            Reason
          </span>
          <span>{item.rejectionReason}</span>
        </p>
      ) : null}
      {item.reviewNotes ? (
        <p className="mt-1 break-words text-meta text-ink-dim">
          <span className="mr-2 font-mono text-label uppercase tracking-[0.14em] text-ink-faint">
            Notes
          </span>
          <span>{item.reviewNotes}</span>
        </p>
      ) : null}
      {item.publishedEntityId ? (
        <p className="mt-1 text-meta text-ink-dim">
          <span className="mr-2 font-mono text-label uppercase tracking-[0.14em] text-ink-faint">
            Published
          </span>
          <span className="break-all font-mono">{item.publishedEntityId}</span>
        </p>
      ) : null}
    </>
  );
}

export function ReviewLanePanel({
  lane,
  items,
  pendingCount,
  emptyCopy,
  now,
  itemActions,
  onAct,
}: {
  lane: ReviewLane;
  items: ReviewItemRecord[];
  pendingCount: number;
  emptyCopy: string;
  now: Date;
  itemActions: Record<string, ReviewItemAction>;
  onAct: ActOnReviewItem;
}) {
  const [expandedItemId, setExpandedItemId] = useState<string | null>(null);
  const [selectedFields, setSelectedFields] = useState<
    Record<string, string[]>
  >({});

  function toggleExpanded(itemId: string) {
    setExpandedItemId((current) => (current === itemId ? null : itemId));
  }

  function toggleField(itemId: string, field: string) {
    setSelectedFields((prev) => {
      const current = prev[itemId] ?? [];
      const next = current.includes(field)
        ? current.filter((f) => f !== field)
        : [...current, field];
      return { ...prev, [itemId]: next };
    });
  }

  return (
    <section aria-label={`${reviewLaneLabels[lane]} lane`}>
      <h3 className="font-display text-xl uppercase text-ink">
        {reviewLaneLabels[lane]}
      </h3>
      <p className="font-mono text-label uppercase tracking-[0.14em] text-ink-faint">
        {items.length} shown / {pendingCount} pending
      </p>
      {items.length === 0 ? (
        <p className="mt-2 text-meta text-ink-dim">{emptyCopy}</p>
      ) : (
        <ol className="mt-2">
          {items.map((item) => {
            const startsAt = draftStartsAt(item);
            const formattedStart = startsAt
              ? formatReviewEventStart(startsAt)
              : null;
            const action = itemActions[item.id];
            const pastPendingDraft =
              item.status === "pending" && isPastEventDraft(item, now);
            return (
              <li key={item.id} className="border-t border-rule py-2">
                <div className="grid gap-2">
                  <div className="min-w-0 flex-1">
                    <button
                      type="button"
                      aria-expanded={expandedItemId === item.id}
                      aria-controls={
                        expandedItemId === item.id
                          ? `review-item-${item.id}`
                          : undefined
                      }
                      onClick={() => toggleExpanded(item.id)}
                      className="pressable min-h-9 w-full break-words py-1 text-left font-sans! text-body! text-ink transition-colors duration-150 hover:text-signal pointer-coarse:min-h-11"
                    >
                      {draftTitle(item)}
                    </button>
                    {formattedStart ? (
                      <p className="mt-1 flex flex-wrap items-center gap-2 font-mono text-label uppercase tracking-[0.14em] text-ink-dim">
                        {pastPendingDraft ? (
                          <span className="border border-rule-strong px-1.5 py-0.5 text-ink">
                            Past
                          </span>
                        ) : null}
                        <span>{formattedStart}</span>
                      </p>
                    ) : null}
                    <ReviewHistory item={item} />
                  </div>

                  {item.status === "pending" ? (
                    <div
                      role="group"
                      aria-label={`Actions for ${draftTitle(item)}`}
                      className="flex flex-wrap gap-2"
                    >
                      {item.lane === "proposed-update" && item.fieldDiffs ? (
                        <Button
                          onClick={() =>
                            onAct(item.id, {
                              kind: "accept-selected",
                              acceptedFields: selectedFields[item.id] ?? [],
                            })
                          }
                          disabled={
                            action !== undefined ||
                            (selectedFields[item.id] ?? []).length === 0
                          }
                        >
                          {action === "accept-selected"
                            ? "Accepting…"
                            : `Accept selected (${(selectedFields[item.id] ?? []).length})`}
                        </Button>
                      ) : (
                        <Button
                          disabled={action !== undefined}
                          onClick={() => onAct(item.id, { kind: "approve" })}
                        >
                          {action === "approve" ? "Approving…" : "Approve"}
                        </Button>
                      )}
                      <RejectButton
                        pending={action === "reject"}
                        busy={action !== undefined}
                        onReject={(reason, notes) =>
                          onAct(item.id, { kind: "reject", reason, notes })
                        }
                      />
                    </div>
                  ) : null}
                </div>

                {expandedItemId === item.id ? (
                  <ReviewItemDetail
                    id={`review-item-${item.id}`}
                    item={item}
                    selectedFields={selectedFields[item.id] ?? []}
                    onToggleField={(field) => toggleField(item.id, field)}
                    action={action}
                    onAct={(request) => onAct(item.id, request)}
                  />
                ) : null}
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}
