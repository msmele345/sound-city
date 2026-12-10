"use client";

import { LoadError } from "@/components/ui/load-error";
import { LoadingRows } from "@/components/ui/loading-rows";
import { SectionMark } from "@/components/ui/section-mark";

import { useAdminSourcesData } from "../admin-data";
import { CreateSourceOwnerForm } from "./create-source-owner-form";
import { CreateSourceTargetForm } from "./create-source-target-form";
import { TargetsByOwner } from "./targets-by-owner";

export function AdminSourceTargets({
  allowDevParser = false,
}: {
  allowDevParser?: boolean;
}) {
  const sources = useAdminSourcesData();
  const { sourcesState } = sources;

  async function handleRetrySources() {
    const recovered = await sources.retrySources();
    if (recovered) {
      document.getElementById("admin-sources-targets-heading")?.focus();
    }
  }

  return (
    <>
      <header className="rise border-b-2 border-rule-strong pb-7">
        <h1
          id="admin-source-targets-heading"
          tabIndex={-1}
          className="scroll-mt-24 font-display text-4xl uppercase leading-[0.9] text-ink sm:text-5xl"
        >
          Sources
        </h1>
        <p className="mt-4 max-w-2xl text-body text-ink-dim">
          Configure where Chicago refresh runs look for events. Targets are
          grouped under source owners — venues, artists, promoters, and listing
          platforms.
        </p>
      </header>

      <div className="mt-10 grid gap-12 lg:grid-cols-[0.95fr_1.25fr]">
        <section
          aria-labelledby="admin-sources-create-heading"
          className="min-w-0 space-y-8"
        >
          <SectionMark
            id="admin-sources-create-heading"
            title="Configure"
            index="Sources / 01"
          />

          <div>
            <CreateSourceOwnerForm onCreate={sources.createSourceOwner} />
            <CreateSourceTargetForm
              owners={sources.snapshot.owners}
              loaded={sourcesState.status === "ready"}
              allowDevParser={allowDevParser}
              onCreate={sources.createSourceTarget}
            />
          </div>
        </section>

        <section
          aria-labelledby="admin-sources-targets-heading"
          className="min-w-0 space-y-10"
        >
          <SectionMark
            id="admin-sources-targets-heading"
            title="Targets by Owner"
            index="Sources / 02"
          />

          {sourcesState.status === "loading" ? (
            <LoadingRows
              label="Loading source targets"
              variant="admin-source-target"
              count={2}
            />
          ) : sourcesState.status === "error" ? (
            <LoadError
              message={sourcesState.message}
              retrying={sourcesState.retrying}
              onRetry={handleRetrySources}
            />
          ) : (
            <TargetsByOwner
              owners={sources.snapshot.owners}
              targets={sources.snapshot.targets}
              healthByTarget={sources.snapshot.healthByTarget}
              targetToggleActions={sources.targetToggleActions}
              allowDevParser={allowDevParser}
              onToggleEnabled={sources.setSourceTargetEnabled}
              onUpdateTarget={sources.updateSourceTarget}
              onDeleteOwner={sources.deleteSourceOwner}
              onDeleteTarget={sources.deleteSourceTarget}
            />
          )}
        </section>
      </div>
    </>
  );
}
