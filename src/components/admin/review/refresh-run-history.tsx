"use client";

import type { SourceTargetRecord } from "../sources/types";
import { metricLine, sourceResultSummary, sourceTargetLabel } from "./format";
import type {
  RefreshRunLogRecord,
  RefreshRunRecord,
  RefreshTargetOutcomeRecord,
} from "./types";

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
        <p className="mb-2 font-mono text-[0.68rem] uppercase tracking-[0.14em] text-ink">
          {sourceSummary}
        </p>
      ) : null}
      {failures.length > 0 ? (
        <ol
          aria-label={`Failed sources for run ${runId}`}
          className="mb-3 space-y-2 border-l-2 border-rule-strong pl-3"
        >
          {failures.map((outcome) => {
            const targetLabel = sourceTargetLabel(
              outcome.sourceTargetId,
              targets,
            );
            return (
              <li
                key={outcome.sourceTargetId}
                aria-label={`${targetLabel} failed target`}
              >
                <p className="truncate font-mono text-[0.68rem] uppercase tracking-[0.14em] text-ink">
                  {targetLabel}
                </p>
                <p className="text-sm text-ink-dim">
                  {outcome.errorDetails?.message ?? "Source refresh failed"}
                </p>
              </li>
            );
          })}
        </ol>
      ) : null}
    </>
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
        <p className="text-sm text-ink-dim">No refresh runs yet.</p>
      ) : (
        <ol>
          {runs.slice(0, 3).map((run) => (
            <li
              key={run.id}
              className="border-t border-rule py-4 first:border-t-0 first:pt-0"
            >
              <RefreshTargetOutcomeSummary
                runId={run.id}
                outcomes={outcomesByRun[run.id] ?? []}
                targets={targets}
              />
              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="font-mono text-[0.68rem] uppercase tracking-[0.14em] text-ink-faint">
                  {run.status} / {metricLine(run)}
                </p>
                <p className="font-mono text-[0.68rem] uppercase tracking-[0.14em] text-ink-faint">
                  {run.finishedAt ?? run.startedAt ?? "pending"}
                </p>
              </div>
              {run.errorSummary ? (
                <p className="mt-2 text-sm text-ink-dim">{run.errorSummary}</p>
              ) : null}
              <ol className="mt-3 space-y-2">
                {(logsByRun[run.id] ?? []).map((log) => (
                  <li
                    key={log.id}
                    className="font-mono text-[0.68rem] uppercase tracking-[0.14em] text-ink-dim"
                  >
                    {log.level} / {log.message}
                  </li>
                ))}
              </ol>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
