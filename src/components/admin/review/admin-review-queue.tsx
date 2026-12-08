"use client";

import { useAdminSourcesData } from "../admin-data";
import { SectionHeading } from "../form-primitives";
import { RefreshControls } from "./refresh-controls";
import { RefreshRunHistory } from "./refresh-run-history";
import { ReviewLanes } from "./review-lanes";
import { SourceHealth } from "./source-health";

export function AdminReviewQueue() {
  const sources = useAdminSourcesData();

  return (
    <>
      <header className="rise border-b-2 border-rule-strong pb-7">
        <h1
          id="admin-review-queue-heading"
          tabIndex={-1}
          className="scroll-mt-24 font-display text-4xl uppercase leading-[0.9] text-ink sm:text-5xl"
        >
          Review Queue
        </h1>
        <p className="mt-4 max-w-2xl text-sm leading-relaxed text-ink-dim">
          Run a manual refresh, read the latest outcomes, and work the review
          lanes. Source health here is derived from run results only.
        </p>
      </header>

      <div className="mt-10 space-y-10">
        <section
          aria-labelledby="admin-review-refresh-heading"
          className="space-y-6"
        >
          <SectionHeading
            id="admin-review-refresh-heading"
            title="Refresh Review"
            index="Review / 01"
          />

          <RefreshControls
            lastRun={sources.refreshSnapshot.runs[0]}
            refreshing={sources.isRefreshing}
            onRunRefresh={sources.runRefresh}
          />

          <RefreshRunHistory
            runs={sources.refreshSnapshot.runs}
            logsByRun={sources.refreshSnapshot.logsByRun}
            outcomesByRun={sources.refreshSnapshot.outcomesByRun}
            targets={sources.snapshot.targets}
          />

          <SourceHealth
            runs={sources.refreshSnapshot.runs}
            reviewItems={sources.refreshSnapshot.reviewItems}
            targets={sources.snapshot.targets}
          />
        </section>

        <section
          aria-labelledby="admin-review-lanes-heading"
          className="space-y-6"
        >
          <SectionHeading
            id="admin-review-lanes-heading"
            title="Review Lanes"
            index="Review / 02"
          />

          <ReviewLanes
            reviewItems={sources.refreshSnapshot.reviewItems}
            isRejectingExpired={sources.isRejectingExpired}
            onRejectExpired={sources.rejectExpiredReviewItems}
            onApprove={sources.approveReviewItem}
            onReject={sources.rejectReviewItem}
            onUpdateDraft={sources.updateReviewDraft}
          />
        </section>
      </div>
    </>
  );
}
