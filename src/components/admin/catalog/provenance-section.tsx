"use client";

import { SourceTrustLine } from "@/components/ui/source-trust-line";

import type { ProvenanceRecord } from "./types";

export function SourceProvenanceList({
  records,
  loaded,
}: {
  records: ProvenanceRecord[];
  loaded: boolean;
}) {
  return (
    <section aria-labelledby="sources-heading">
      <h2
        id="sources-heading"
        tabIndex={-1}
        className="scroll-mt-24 font-display text-2xl uppercase leading-none text-ink"
      >
        Source Provenance
      </h2>
      {loaded && records.length === 0 ? (
        <p className="mt-2 text-body text-ink-dim">No source provenance yet.</p>
      ) : null}
      <ol className="mt-2">
        {records.map((provenance, index) => (
          <li
            key={`${provenance.url}-${index}`}
            className="border-b border-rule py-4"
          >
            <SourceTrustLine source={provenance} />
          </li>
        ))}
      </ol>
    </section>
  );
}
