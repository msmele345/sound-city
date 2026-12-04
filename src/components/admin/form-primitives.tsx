"use client";

import { useId, type FormEvent, type ReactNode, type Ref } from "react";

export function formValue(form: FormData, name: string) {
  return String(form.get(name) ?? "");
}

export function formNumber(form: FormData, name: string) {
  const value = formValue(form, name);
  return value ? Number(value) : null;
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
  error,
  inputRef,
  onInput,
}: {
  label: string;
  name: string;
  defaultValue?: string | number;
  required?: boolean;
  type?: string;
  /** A problem with this field, shown under it and read with it. */
  error?: string | null;
  inputRef?: Ref<HTMLInputElement>;
  onInput?(): void;
}) {
  const errorId = useId();
  return (
    <div>
      <label className="block font-mono text-label uppercase tracking-[0.16em] text-ink-faint">
        {label}
        <input
          ref={inputRef}
          name={name}
          required={required}
          type={type}
          defaultValue={defaultValue}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? errorId : undefined}
          onInput={onInput}
          className="mt-2 w-full border border-rule bg-bg px-3 py-2 font-sans text-sm normal-case tracking-normal text-ink aria-invalid:border-rule-strong"
        />
      </label>
      {error ? (
        <p id={errorId} className="mt-2 text-meta text-ink">
          {error}
        </p>
      ) : null}
    </div>
  );
}

export function SelectField({
  label,
  name,
  options,
  defaultValue,
}: {
  label: string;
  name: string;
  options: readonly string[];
  defaultValue?: string;
}) {
  return (
    <label className="block font-mono text-label uppercase tracking-[0.16em] text-ink-faint">
      {label}
      <select
        name={name}
        defaultValue={defaultValue}
        className="mt-2 w-full border border-rule bg-bg px-3 py-2 text-sm text-ink"
      >
        {options.map((option) => (
          <option key={option} value={option}>
            {option}
          </option>
        ))}
      </select>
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
    <label className="block font-mono text-label uppercase tracking-[0.16em] text-ink-faint">
      {label}
      <textarea
        name={name}
        defaultValue={defaultValue}
        className="mt-2 min-h-24 w-full border border-rule bg-bg px-3 py-2 font-sans text-sm normal-case tracking-normal text-ink"
      />
    </label>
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

export function RowButton({
  onClick,
  children,
}: {
  onClick(): void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="min-h-9 border border-rule px-3 py-2 font-mono text-label uppercase tracking-[0.14em] text-ink-dim transition-colors duration-150 pointer-coarse:min-h-11 hover:bg-panel hover:text-signal"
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
  id,
}: {
  title: string;
  index: string;
  id?: string;
}) {
  return (
    <div className="flex items-end justify-between gap-4 border-b-2 border-rule-strong pb-2">
      <h2
        id={id}
        className="font-display text-2xl uppercase leading-none text-ink sm:text-3xl"
      >
        {title}
      </h2>
      <span className="font-mono text-label uppercase tracking-[0.18em] text-ink-faint">
        {index}
      </span>
    </div>
  );
}
