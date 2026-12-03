"use client";

import type { ProvenanceRecord } from "./types";

export function SourceProvenanceList({
  records,
}: {
  records: ProvenanceRecord[];
}) {
  return (
    <section aria-labelledby="sources-heading">
      <h2
        id="sources-heading"
        className="font-display text-2xl uppercase leading-none text-ink"
      >
        Source Provenance
      </h2>
      <ol className="mt-2">
        {records.map((provenance, index) => (
          <li
            key={`${provenance.url}-${index}`}
            className="border-b border-rule py-4"
          >
            <h3 className="font-display text-xl uppercase text-ink">
              {provenance.title}
            </h3>
            <p className="mt-1 font-mono text-[0.68rem] uppercase tracking-[0.14em] text-ink-faint">
              Verified {provenance.lastVerifiedAt}
            </p>
            <a
              href={provenance.url}
              target="_blank"
              rel="noreferrer"
              className="mt-2 inline-flex font-mono text-[0.68rem] uppercase tracking-[0.14em] text-signal underline decoration-rule-strong underline-offset-4"
            >
              Source URL
            </a>
          </li>
        ))}
      </ol>
    </section>
  );
}
