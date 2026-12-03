"use client";

import type { SourceTargetRecord } from "../sources/types";
import { healthMetrics } from "./format";
import type { RefreshRunRecord, ReviewItemRecord } from "./types";

export function SourceHealth({
  runs,
  reviewItems,
  targets,
}: {
  runs: RefreshRunRecord[];
  reviewItems: ReviewItemRecord[];
  targets: SourceTargetRecord[];
}) {
  const { coverage, approvalRate } = healthMetrics(runs, reviewItems, targets);

  return (
    <section aria-label="Source health" className="border-b border-rule pb-6">
      <h3 className="font-display text-2xl uppercase leading-none text-ink">
        Source Health
      </h3>
      <p className="mt-2 text-sm text-ink-dim">
        Operational health is derived from target outcomes and does not change
        enablement, trust, or confidence.
      </p>
      <div className="mt-3 flex flex-wrap gap-x-6 gap-y-2 font-mono text-[0.68rem] uppercase tracking-[0.14em] text-ink-faint">
        <span>Last coverage: {coverage}</span>
        <span>Approval rate: {approvalRate}</span>
      </div>
    </section>
  );
}
