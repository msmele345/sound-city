"use client";

import { Field } from "../form-primitives";
import type { ProvenanceInput, ProvenanceRecord } from "./types";

export function csv(value: string) {
  return value
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
}

export function provenanceFromForm(form: FormData): ProvenanceInput {
  return {
    title: String(form.get("sourceTitle") ?? ""),
    url: String(form.get("sourceUrl") ?? ""),
    lastVerifiedAt: String(form.get("sourceLastVerifiedAt") ?? ""),
  };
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
        defaultValue={provenance?.lastVerifiedAt}
        type="date"
      />
    </fieldset>
  );
}
