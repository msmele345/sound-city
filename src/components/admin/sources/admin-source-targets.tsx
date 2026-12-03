"use client";

import Link from "next/link";
import { useMemo, type FormEvent } from "react";

import { formValue, SectionHeading, SubmitButton } from "../form-primitives";
import { RefreshControls } from "../review/refresh-controls";
import { RefreshRunHistory } from "../review/refresh-run-history";
import { ReviewLanes } from "../review/review-lanes";
import { SourceHealth } from "../review/source-health";
import { useAdminSession } from "../use-admin-session";
import { CreateSourceOwnerForm } from "./create-source-owner-form";
import { CreateSourceTargetForm } from "./create-source-target-form";
import { TargetsByOwner } from "./targets-by-owner";
import { realParserStrategies, type ParserStrategy } from "./types";
import { useAdminSources } from "./use-admin-sources";

export function AdminSourceTargets({
  allowDevParser = false,
}: {
  allowDevParser?: boolean;
}) {
  const session = useAdminSession();
  const sources = useAdminSources(session);

  const parserStrategies = useMemo<ParserStrategy[]>(
    () =>
      allowDevParser
        ? [...realParserStrategies, "dev-static"]
        : realParserStrategies,
    [allowDevParser],
  );

  async function unlockAdmin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    await sources.unlock(formValue(form, "adminSecret"));
  }

  return (
    <div className="relative z-10 mx-auto w-full max-w-[78rem] px-5 py-8 sm:px-8 lg:px-12">
      <header className="rise border-b-2 border-rule-strong pb-7">
        <div className="flex flex-wrap gap-x-6 gap-y-2">
          <Link
            href="/"
            className="font-mono text-xs uppercase tracking-[0.24em] text-signal underline decoration-rule-strong underline-offset-4"
          >
            Back to dashboard
          </Link>
          <Link
            href="/admin"
            className="font-mono text-xs uppercase tracking-[0.24em] text-signal underline decoration-rule-strong underline-offset-4"
          >
            Admin catalog
          </Link>
        </div>
        <h1 className="pointer-events-none mt-4 font-display text-[clamp(3rem,10vw,7rem)] uppercase leading-[0.84] text-ink">
          Source Targets
        </h1>
        <p className="mt-4 max-w-2xl text-sm leading-relaxed text-ink-dim">
          Configure where Chicago refresh runs look for events. Targets are
          grouped under source owners — venues, artists, promoters, and listing
          platforms.
        </p>
      </header>

      <p
        role="alert"
        aria-label="Source targets status"
        className="mt-5 border-y border-rule py-3 font-mono text-xs uppercase tracking-[0.16em] text-ink-dim"
      >
        {sources.status}
      </p>

      {sources.requiresSecret ? (
        <form
          aria-label="Unlock source targets"
          className="mt-8 max-w-xl border-b border-rule pb-6"
          onSubmit={unlockAdmin}
        >
          <label className="block font-mono text-[0.68rem] uppercase tracking-[0.16em] text-ink-faint">
            Admin secret
            <input
              name="adminSecret"
              required
              type="password"
              autoComplete="current-password"
              className="mt-2 w-full border border-rule bg-bg px-3 py-2 font-sans text-sm normal-case tracking-normal text-ink"
            />
          </label>
          <div className="mt-4">
            <SubmitButton>Unlock admin</SubmitButton>
          </div>
        </form>
      ) : null}

      {sources.requiresSecret ? null : (
        <main className="mt-10 grid gap-12 lg:grid-cols-[0.95fr_1.25fr]">
          <section aria-labelledby="create-heading" className="space-y-8">
            <SectionHeading title="Configure" index="Sources / 01" />

            <RefreshControls
              lastRun={sources.refreshSnapshot.runs[0]}
              onRunRefresh={sources.runRefresh}
            />

            <CreateSourceOwnerForm onCreate={sources.createSourceOwner} />

            <CreateSourceTargetForm
              owners={sources.snapshot.owners}
              parserStrategies={parserStrategies}
              onCreate={sources.createSourceTarget}
            />
          </section>

          <section aria-labelledby="lists-heading" className="space-y-10">
            <SectionHeading title="Refresh Review" index="Runs / 02" />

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

            <ReviewLanes
              reviewItems={sources.refreshSnapshot.reviewItems}
              isRejectingExpired={sources.isRejectingExpired}
              onRejectExpired={sources.rejectExpiredReviewItems}
              onApprove={sources.approveReviewItem}
              onReject={sources.rejectReviewItem}
              onUpdateDraft={sources.updateReviewDraft}
            />

            <SectionHeading title="Targets by Owner" index="Review / 02" />

            <TargetsByOwner
              owners={sources.snapshot.owners}
              targets={sources.snapshot.targets}
              healthByTarget={sources.snapshot.healthByTarget}
              parserStrategies={parserStrategies}
              onToggleEnabled={sources.setSourceTargetEnabled}
              onUpdateTarget={sources.updateSourceTarget}
              onDeleteOwner={sources.deleteSourceOwner}
              onDeleteTarget={sources.deleteSourceTarget}
            />
          </section>
        </main>
      )}
    </div>
  );
}
