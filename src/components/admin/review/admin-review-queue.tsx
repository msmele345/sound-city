"use client";

import { Suspense } from "react";

import { LoadError } from "@/components/ui/load-error";
import { LoadingRows } from "@/components/ui/loading-rows";
import { SectionMark } from "@/components/ui/section-mark";

import { useAdminSourcesData } from "../admin-data";
import { RefreshControls } from "./refresh-controls";
import { RefreshRunHistory } from "./refresh-run-history";
import { ReviewLanes } from "./review-lanes";
import { SourceHealth } from "./source-health";

export function AdminReviewQueue() {
  const sources = useAdminSourcesData();
  const { refreshState, sourcesState } = sources;

  async function handleRetryRefresh() {
    const recovered = await sources.retryRefresh();
    if (recovered) {
      document.getElementById("admin-review-refresh-heading")?.focus();
    }
  }

  async function handleRetrySources() {
    const recovered = await sources.retrySources();
    if (recovered) {
      document.getElementById("source-health-heading")?.focus();
    }
  }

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
        <p className="mt-4 max-w-2xl text-body text-ink-dim">
          Run a manual refresh, read the latest outcomes, and work the review
          lanes. Source health here is derived from run results only.
        </p>
      </header>

      <div className="mt-10 space-y-10">
        <section
          aria-labelledby="admin-review-refresh-heading"
          className="space-y-6"
        >
          <SectionMark
            id="admin-review-refresh-heading"
            title="Refresh Review"
            index="Review / 01"
          />

          <RefreshControls
            lastRun={sources.refreshSnapshot.runs[0]}
            refreshing={sources.isRefreshing}
            onRunRefresh={sources.runRefresh}
          />

          {refreshState.status === "loading" ? (
            <>
              <LoadingRows
                label="Loading refresh runs"
                variant="admin-run"
                count={2}
              />
              <LoadingRows
                label="Loading source health"
                variant="admin-health"
                count={1}
              />
            </>
          ) : refreshState.status === "error" ? (
            <LoadError
              message={refreshState.message}
              retrying={refreshState.retrying}
              onRetry={handleRetryRefresh}
            />
          ) : (
            <>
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
                sourcesState={sourcesState}
                onRetrySources={handleRetrySources}
              />
            </>
          )}
        </section>

        <section
          aria-labelledby="admin-review-lanes-heading"
          className="space-y-6"
        >
          <SectionMark
            id="admin-review-lanes-heading"
            title="Review Lanes"
            index="Review / 02"
          />

          {refreshState.status === "loading" ? (
            <LoadingRows
              label="Loading review lanes"
              variant="admin-lane"
              count={4}
            />
          ) : refreshState.status === "ready" ? (
            <Suspense
              fallback={
                <LoadingRows
                  label="Loading review lanes"
                  variant="admin-lane"
                  count={4}
                />
              }
            >
              <ReviewLanes
                reviewItems={sources.refreshSnapshot.reviewItems}
                isRejectingExpired={sources.isRejectingExpired}
                onRejectExpired={sources.rejectExpiredReviewItems}
                itemActions={sources.reviewItemActions}
                onAct={sources.actOnReviewItem}
              />
            </Suspense>
          ) : null}
        </section>
      </div>
    </>
  );
}
