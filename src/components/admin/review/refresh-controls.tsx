"use client";

import { Button } from "@/components/ui/button";
import {
  formatRefreshRunStatus,
  formatRefreshRunTime,
} from "@/components/ui/format";

import type { RefreshRunRecord } from "./types";

export function RefreshControls({
  lastRun,
  refreshing,
  onRunRefresh,
}: {
  lastRun?: RefreshRunRecord;
  refreshing: boolean;
  onRunRefresh(): void;
}) {
  return (
    <section aria-label="Manual refresh" className="border-b border-rule pb-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="font-display text-2xl uppercase leading-none text-ink">
            Refresh Run
          </h3>
          <p className="mt-2 font-mono text-label uppercase tracking-[0.14em] text-ink-faint">
            {lastRun
              ? `Last run / ${formatRefreshRunStatus(lastRun.status)} / ${formatRefreshRunTime(lastRun)}`
              : "No runs recorded"}
          </p>
        </div>
        <Button disabled={refreshing} onClick={onRunRefresh}>
          {refreshing ? "Running refresh…" : "Run refresh"}
        </Button>
      </div>
    </section>
  );
}
