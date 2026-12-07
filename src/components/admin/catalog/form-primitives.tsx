"use client";

import { Field } from "../form-primitives";
import type {
  CatalogChoice,
  ProvenanceInput,
  ProvenanceRecord,
} from "./types";

export function csv(value: string) {
  return value
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
}

/** Venues or artists as select options: the slug is sent, the name shown. */
export function choiceOptions(choices: readonly CatalogChoice[]) {
  return choices.map((choice) => ({ value: choice.slug, label: choice.name }));
}

/** The name of the venue or artist with this slug, or the slug if none. */
export function choiceName(choices: readonly CatalogChoice[], slug: string) {
  return choices.find((choice) => choice.slug === slug)?.name ?? slug;
}

export function provenanceFromForm(form: FormData): ProvenanceInput {
  return {
    title: String(form.get("sourceTitle") ?? ""),
    url: String(form.get("sourceUrl") ?? ""),
    lastVerifiedAt: String(form.get("sourceLastVerifiedAt") ?? ""),
  };
}

/**
 * The saved date of a stored Last verified value, as a date input value.
 * Postgres sends a timestamp ("2026-05-15 00:00:00"), fixtures a date, and
 * either may be ISO ("2026-05-15T00:00:00.000Z"). The date is read as written,
 * never converted through a time zone, so the day cannot shift.
 */
function verifiedDateInputValue(lastVerifiedAt: string) {
  return lastVerifiedAt.trim().match(/^\d{4}-\d{2}-\d{2}/)?.[0] ?? "";
}

export function ProvenanceFields({
  provenance,
}: {
  provenance?: ProvenanceRecord;
}) {
  return (
    <fieldset className="grid min-w-0 gap-4 border-t border-rule pt-4 sm:col-span-2 sm:grid-cols-2">
      <legend className="float-left mb-1 w-full font-mono text-label uppercase tracking-[0.16em] text-ink-dim">
        Provenance
      </legend>
      <Field
        label="Source title"
        name="sourceTitle"
        defaultValue={provenance?.title}
      />
      <Field
        label="Source URL"
        name="sourceUrl"
        defaultValue={provenance?.url}
      />
      <Field
        label="Last verified"
        name="sourceLastVerifiedAt"
        defaultValue={
          provenance ? verifiedDateInputValue(provenance.lastVerifiedAt) : undefined
        }
        type="date"
      />
    </fieldset>
  );
}
