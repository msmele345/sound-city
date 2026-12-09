"use client";

import { useEffect, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { formatChicagoDateTime } from "@/components/ui/format";

import { keepFocusAfterFailure } from "./action-focus";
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
  ReviewItemRequest,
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

  // A decision takes its item out of the list, so focus would fall to the
  // page. Remember who was beside the item to hand focus to a neighbour.
  const leaving = useRef<{ id: string; neighbours: (string | undefined)[] } | null>(
    null,
  );
  const disclosures = useRef(new Map<string, HTMLButtonElement>());
  const headingRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    const gone = leaving.current;
    if (!gone) return;
    if (items.find((item) => item.id === gone.id)?.status === "pending") return;
    leaving.current = null;
    // Never take focus from a control the maintainer moved to while the
    // request ran. Focus on the page itself (body, main) was dropped, not chosen.
    const active = document.activeElement;
    if (active instanceof HTMLElement && active.tabIndex >= 0) return;
    const target = [gone.id, ...gone.neighbours]
      .map((id) => (id ? disclosures.current.get(id) : undefined))
      .find((button) => button !== undefined);
    (target ?? headingRef.current)?.focus();
  }, [items]);

  async function act(
    itemId: string,
    request: ReviewItemRequest,
    button: HTMLElement | null,
  ) {
    const decision = request.kind !== "save-draft";
    if (decision) {
      if (itemActions[itemId]) return false;
      const index = items.findIndex((item) => item.id === itemId);
      leaving.current = {
        id: itemId,
        neighbours: [items[index + 1]?.id, items[index - 1]?.id],
      };
    }
    const ok = await onAct(itemId, request);
    if (!ok) {
      if (decision && leaving.current?.id === itemId) leaving.current = null;
      keepFocusAfterFailure(button);
    }
    return ok;
  }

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
      <h3
        ref={headingRef}
        tabIndex={-1}
        className="font-display text-xl uppercase text-ink"
      >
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
            const chosenFields = selectedFields[item.id] ?? [];
            const pastPendingDraft =
              item.status === "pending" && isPastEventDraft(item, now);
            return (
              <li key={item.id} className="border-t border-rule py-2">
                <div className="grid gap-2">
                  <div className="min-w-0 flex-1">
                    <button
                      type="button"
                      ref={(node) => {
                        if (node) disclosures.current.set(item.id, node);
                        else disclosures.current.delete(item.id);
                      }}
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
                      className="flex flex-wrap items-start gap-2"
                    >
                      {item.lane === "proposed-update" && item.fieldDiffs ? (
                        <Button
                          onClick={(event) =>
                            act(
                              item.id,
                              {
                                kind: "accept-selected",
                                acceptedFields: chosenFields,
                              },
                              event.currentTarget,
                            )
                          }
                          disabled={
                            action !== undefined || chosenFields.length === 0
                          }
                        >
                          {action === "accept-selected"
                            ? "Accepting…"
                            : `Accept selected (${chosenFields.length})`}
                        </Button>
                      ) : (
                        <Button
                          disabled={action !== undefined}
                          onClick={(event) =>
                            act(item.id, { kind: "approve" }, event.currentTarget)
                          }
                        >
                          {action === "approve" ? "Approving…" : "Approve"}
                        </Button>
                      )}
                      <RejectButton
                        pending={action === "reject"}
                        busy={action !== undefined}
                        onReject={(reason, notes) =>
                          act(item.id, { kind: "reject", reason, notes }, null)
                        }
                      />
                    </div>
                  ) : null}
                </div>

                {expandedItemId === item.id ? (
                  <ReviewItemDetail
                    id={`review-item-${item.id}`}
                    item={item}
                    selectedFields={chosenFields}
                    onToggleField={(field) => toggleField(item.id, field)}
                    action={action}
                    onAct={(request, button) => act(item.id, request, button)}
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
