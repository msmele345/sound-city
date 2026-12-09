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
      <dl className="mt-4 flex flex-wrap gap-x-10 gap-y-4">
        {[
          { label: "Last coverage", value: coverage },
          { label: "Approval rate", value: approvalRate },
        ].map((readout) => (
          <div key={readout.label}>
            <dt className="font-mono text-label uppercase tracking-[0.16em] text-ink-faint">
              {readout.label}
            </dt>
            <dd className="mt-1 font-mono text-2xl font-semibold leading-none tabular-nums text-ink">
              {readout.value}
            </dd>
          </div>
        ))}
      </dl>
      <p className="mt-4 max-w-2xl text-meta text-ink-dim">
        Operational health is derived from target outcomes and does not change
        enablement, trust, or confidence.
      </p>
    </section>
  );
}
