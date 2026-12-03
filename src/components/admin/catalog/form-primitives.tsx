"use client";

import type { FormEvent, ReactNode } from "react";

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

export function formValue(form: FormData, name: string) {
  return String(form.get(name) ?? "");
}

export function formNumber(form: FormData, name: string) {
  const value = formValue(form, name);
  return value ? Number(value) : null;
}

export function provenanceFromForm(form: FormData): ProvenanceInput {
  return {
    title: String(form.get("sourceTitle") ?? ""),
    url: String(form.get("sourceUrl") ?? ""),
    lastVerifiedAt: String(form.get("sourceLastVerifiedAt") ?? ""),
  };
}

export function confirmDelete(label: string) {
  return window.confirm(`Delete ${label}? This cannot be undone.`);
}

export function handleFormSubmit(
  handler: (form: FormData) => Promise<unknown> | void,
) {
  return async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    await handler(form);
  };
}

export function Field({
  label,
  name,
  defaultValue,
  required = true,
  type = "text",
}: {
  label: string;
  name: string;
  defaultValue?: string | number;
  required?: boolean;
  type?: string;
}) {
  return (
    <label className="block font-mono text-[0.68rem] uppercase tracking-[0.16em] text-ink-faint">
      {label}
      <input
        name={name}
        required={required}
        type={type}
        defaultValue={defaultValue}
        className="mt-2 w-full border border-rule bg-bg px-3 py-2 font-sans text-sm normal-case tracking-normal text-ink"
      />
    </label>
  );
}

export function TextAreaField({
  label,
  name,
  defaultValue,
}: {
  label: string;
  name: string;
  defaultValue?: string;
}) {
  return (
    <label className="block font-mono text-[0.68rem] uppercase tracking-[0.16em] text-ink-faint">
      {label}
      <textarea
        name={name}
        defaultValue={defaultValue}
        className="mt-2 min-h-24 w-full border border-rule bg-bg px-3 py-2 font-sans text-sm normal-case tracking-normal text-ink"
      />
    </label>
  );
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

export function FormGrid({ children }: { children: ReactNode }) {
  return <div className="grid gap-4 sm:grid-cols-2">{children}</div>;
}

export function SubmitButton({ children }: { children: ReactNode }) {
  return (
    <button
      type="submit"
      className="border border-rule px-3 py-2 font-mono text-[0.68rem] uppercase tracking-[0.14em] text-signal transition-colors duration-150 hover:bg-panel hover:text-ink"
    >
      {children}
    </button>
  );
}

export function DeleteButton({ onClick }: { onClick(): void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="border border-rule px-3 py-2 font-mono text-[0.68rem] uppercase tracking-[0.14em] text-ink-dim transition-colors duration-150 hover:bg-panel hover:text-signal"
    >
      Delete
    </button>
  );
}

export function SectionHeading({
  title,
  index,
}: {
  title: string;
  index: string;
}) {
  return (
    <div className="flex items-end justify-between gap-4 border-b-2 border-rule-strong pb-2">
      <h2 className="font-display text-2xl uppercase leading-none text-ink sm:text-3xl">
        {title}
      </h2>
      <span className="font-mono text-[0.7rem] uppercase tracking-[0.18em] text-ink-faint">
        {index}
      </span>
    </div>
  );
}
