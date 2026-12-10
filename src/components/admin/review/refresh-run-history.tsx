"use client";

import { useState } from "react";

import {
  formatRefreshRunStatus,
  formatRefreshRunTime,
} from "@/components/ui/format";

import { Disclosure } from "../form-primitives";
import type { SourceTargetRecord } from "../sources/types";
import {
  metricLine,
  sourceResultSummary,
  sourceTargetName,
  type FailedTargetName,
} from "./format";
import type {
  RefreshRunLogRecord,
  RefreshRunRecord,
  RefreshTargetOutcomeRecord,
} from "./types";

function FailedTarget({ target }: { target: FailedTargetName }) {
  switch (target.kind) {
    case "linked":
      return (
        <a
          href={target.url}
          title={target.url}
          target="_blank"
          rel="noreferrer"
          className="inline-flex min-h-9 min-w-9 max-w-full items-center break-all font-sans text-meta text-signal underline decoration-rule-strong underline-offset-4 transition-colors duration-150 pointer-coarse:min-h-11 pointer-coarse:min-w-11 hover:text-ink"
        >
          {target.label}
        </a>
      );
    case "removed":
      return (
        <span className="font-sans text-meta text-ink">
          Removed source target{" "}
          <span className="break-all font-mono text-label tracking-[0.08em]">
            {target.id}
          </span>
        </span>
      );
    case "unlinked":
      return (
        <span className="break-all font-sans text-meta text-ink">
          {target.label}
        </span>
      );
  }
}

function RefreshTargetOutcomeSummary({
  runId,
  outcomes,
  targets,
}: {
  runId: string;
  outcomes: RefreshTargetOutcomeRecord[];
  targets: SourceTargetRecord[];
}) {
  const sourceSummary = sourceResultSummary(outcomes);
  const failures = outcomes.filter((outcome) => outcome.status === "failed");

  return (
    <>
      {sourceSummary ? (
        <p className="mt-2 text-meta text-ink">{sourceSummary}</p>
      ) : null}
      {failures.length > 0 ? (
        <ol
          aria-label={`Failed source targets for run ${runId}`}
          className="mt-2 space-y-2 border-l-2 border-rule-strong pl-3"
        >
          {failures.map((outcome) => {
            const target = sourceTargetName(outcome.sourceTargetId, targets);
            return (
              <li key={outcome.sourceTargetId} aria-label={`${target.label} failed`}>
                <FailedTarget target={target} />
                <p className="text-meta text-ink-dim">
                  {outcome.errorDetails?.message ?? "Source target refresh failed"}
                </p>
              </li>
            );
          })}
        </ol>
      ) : null}
    </>
  );
}

/** A run's log lines, closed until asked for. Each run opens on its own. */
function RunLogs({
  runId,
  logs,
}: {
  runId: string;
  logs: RefreshRunLogRecord[];
}) {
  const [open, setOpen] = useState(false);

  if (logs.length === 0) {
    return <p className="mt-3 text-meta text-ink-dim">No logs for this run.</p>;
  }

  return (
    <div className="mt-3">
      <Disclosure
        label={
          <>
            Logs ({logs.length}){" "}
            <span className="sr-only">for run {runId}</span>
          </>
        }
        open={open}
        onToggle={() => setOpen((current) => !current)}
      >
        <ol className="mt-3 space-y-2 border-l-2 border-rule pl-3">
          {logs.map((log) => (
            <li key={log.id} className="flex flex-wrap items-baseline gap-x-3">
              <span className="font-mono text-label uppercase tracking-[0.14em] text-ink-faint">
                {log.level}
              </span>
              <span className="min-w-0 break-words text-meta text-ink-dim">
                {log.message}
              </span>
            </li>
          ))}
        </ol>
      </Disclosure>
    </div>
  );
}

export function RefreshRunHistory({
  runs,
  logsByRun,
  outcomesByRun,
  targets,
}: {
  runs: RefreshRunRecord[];
  logsByRun: Record<string, RefreshRunLogRecord[]>;
  outcomesByRun: Record<string, RefreshTargetOutcomeRecord[]>;
  targets: SourceTargetRecord[];
}) {
  return (
    <section aria-label="Refresh run history" className="border-b border-rule pb-6">
      {runs.length === 0 ? (
        <p className="text-meta text-ink-dim">No refresh runs yet.</p>
      ) : (
        <ol>
          {runs.slice(0, 3).map((run) => (
            <li
              key={run.id}
              className="border-t border-rule py-4 first:border-t-0 first:pt-0"
            >
              <article aria-label={`Refresh run ${run.id}`}>
                <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                  <p className="font-mono text-label uppercase tracking-[0.14em] text-ink">
                    {formatRefreshRunStatus(run.status)}
                  </p>
                  <p className="font-mono text-label uppercase tracking-[0.14em] text-ink-faint">
                    {formatRefreshRunTime(run)}
                  </p>
                </div>
                <p className="mt-1 break-all font-mono text-label tracking-[0.08em] text-ink-faint">
                  {run.id}
                </p>
                <p className="mt-2 font-mono text-label uppercase tracking-[0.14em] text-ink-dim">
                  {metricLine(run)}
                </p>
                <RefreshTargetOutcomeSummary
                  runId={run.id}
                  outcomes={outcomesByRun[run.id] ?? []}
                  targets={targets}
                />
                {run.errorSummary ? (
                  <p className="mt-2 flex flex-wrap items-baseline gap-x-3">
                    <span className="font-mono text-label uppercase tracking-[0.14em] text-ink-faint">
                      Run error
                    </span>
                    <span className="text-meta text-ink-dim">
                      {run.errorSummary}
                    </span>
                  </p>
                ) : null}
                <RunLogs runId={run.id} logs={logsByRun[run.id] ?? []} />
              </article>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
