"use client";

import { Field } from "../form-primitives";
import type { ProvenanceInput, ProvenanceRecord } from "./types";

export function csv(value: string) {
  return value
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
}

export function isoInputValue(value: string) {
  return value.slice(0, 16);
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
    <>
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
    </>
  );
}
