"use client";

import { LoadError } from "@/components/ui/load-error";

import type { SourceTargetRecord } from "../sources/types";
import type { AdminLoadState } from "../use-admin-session";
import { healthMetrics } from "./format";
import type { RefreshRunRecord, ReviewItemRecord } from "./types";

const readyState: AdminLoadState = { status: "ready" };

export function SourceHealth({
  runs,
  reviewItems,
  targets,
  sourcesState = readyState,
  onRetrySources,
}: {
  runs: RefreshRunRecord[];
  reviewItems: ReviewItemRecord[];
  targets: SourceTargetRecord[];
  sourcesState?: AdminLoadState;
  onRetrySources?: () => void;
}) {
  const { coverage, approvalRate } = healthMetrics(
    runs,
    reviewItems,
    targets,
    sourcesState.status === "ready",
  );

  return (
    <section aria-label="Source health" className="border-b border-rule pb-6">
      <h3
        id="source-health-heading"
        tabIndex={-1}
        className="scroll-mt-24 font-display text-2xl uppercase leading-none text-ink"
      >
        Source Health
      </h3>
      <dl className="mt-4 flex flex-wrap gap-x-10 gap-y-4">
        {[
          { id: "source-health-coverage", label: "Last coverage", value: coverage },
          { id: "source-health-approval", label: "Approval rate", value: approvalRate },
        ].map((readout) => (
          <div key={readout.label}>
            <dt
              id={readout.id}
              className="font-mono text-label uppercase tracking-[0.16em] text-ink-faint"
            >
              {readout.label}
            </dt>
            <dd
              aria-labelledby={readout.id}
              className="mt-1 font-mono text-2xl font-semibold leading-none tabular-nums text-ink"
            >
              {readout.value}
            </dd>
          </div>
        ))}
      </dl>
      {sourcesState.status === "error" && onRetrySources ? (
        <div className="mt-4">
          <LoadError
            message={sourcesState.message}
            retrying={sourcesState.retrying}
            onRetry={onRetrySources}
          />
        </div>
      ) : null}
      <p className="mt-4 max-w-2xl text-meta text-ink-dim">
        Operational health is derived from target outcomes and does not change
        enablement, trust, or confidence.
      </p>
    </section>
  );
}
