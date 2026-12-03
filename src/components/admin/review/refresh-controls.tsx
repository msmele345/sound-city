"use client";

import { RowButton } from "../form-primitives";
import { metricLine } from "./format";
import type { RefreshRunRecord } from "./types";

export function RefreshControls({
  lastRun,
  onRunRefresh,
}: {
  lastRun?: RefreshRunRecord;
  onRunRefresh(): void;
}) {
  return (
    <section aria-label="Manual refresh" className="border-b border-rule pb-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="font-display text-2xl uppercase leading-none text-ink">
            Refresh Run
          </h3>
          <p className="mt-2 font-mono text-[0.68rem] uppercase tracking-[0.14em] text-ink-faint">
            {lastRun
              ? `${lastRun.status} / ${metricLine(lastRun)}`
              : "No runs recorded"}
          </p>
        </div>
        <RowButton onClick={onRunRefresh}>Run refresh</RowButton>
      </div>
    </section>
  );
}
