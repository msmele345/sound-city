"use client";

import { useMemo } from "react";

import { useAdminSourcesData } from "../admin-data";
import { SectionHeading } from "../form-primitives";
import { CreateSourceOwnerForm } from "./create-source-owner-form";
import { CreateSourceTargetForm } from "./create-source-target-form";
import { TargetsByOwner } from "./targets-by-owner";
import { realParserStrategies, type ParserStrategy } from "./types";

export function AdminSourceTargets({
  allowDevParser = false,
}: {
  allowDevParser?: boolean;
}) {
  const sources = useAdminSourcesData();

  const parserStrategies = useMemo<ParserStrategy[]>(
    () =>
      allowDevParser
        ? [...realParserStrategies, "dev-static"]
        : realParserStrategies,
    [allowDevParser],
  );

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
        <p className="mt-4 max-w-2xl text-sm leading-relaxed text-ink-dim">
          Configure where Chicago refresh runs look for events. Targets are
          grouped under source owners — venues, artists, promoters, and listing
          platforms.
        </p>
      </header>

      <div className="mt-10 grid gap-12 lg:grid-cols-[0.95fr_1.25fr]">
        <section
          aria-labelledby="admin-sources-create-heading"
          className="space-y-8"
        >
          <SectionHeading
            id="admin-sources-create-heading"
            title="Configure"
            index="Sources / 01"
          />

          <CreateSourceOwnerForm onCreate={sources.createSourceOwner} />

          <CreateSourceTargetForm
            owners={sources.snapshot.owners}
            parserStrategies={parserStrategies}
            onCreate={sources.createSourceTarget}
          />
        </section>

        <section
          aria-labelledby="admin-sources-targets-heading"
          className="space-y-10"
        >
          <SectionHeading
            id="admin-sources-targets-heading"
            title="Targets by Owner"
            index="Sources / 02"
          />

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
      </div>
    </>
  );
}
