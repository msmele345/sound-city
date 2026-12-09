"use client";

import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Chip } from "@/components/ui/chip";

import { Field, ReadOnlyField, TextAreaField } from "../form-primitives";
import { draftFields, readDraft } from "./draft-fields";
import {
  draftFieldLabel,
  draftTitle,
  evidenceEntries,
  formatDraftField,
} from "./format";
import type {
  ReviewItemAction,
  ReviewItemRecord,
  ReviewItemRequest,
} from "./types";

// Values are prose, so they leave the chip's uppercase mono label style.
const changeValueClass =
  "mt-1 block font-sans text-meta normal-case tracking-normal text-ink";

const sectionLabelClass =
  "font-mono text-label uppercase tracking-[0.14em] text-ink-faint";

function EditableDraft({
  item,
  action,
  onAct,
}: {
  item: ReviewItemRecord;
  action: ReviewItemAction | undefined;
  onAct(request: ReviewItemRequest, button: HTMLElement | null): Promise<boolean>;
}) {
  const fields = draftFields(item.normalizedDraft);
  const [problem, setProblem] = useState<{ key: string; error: string } | null>(
    null,
  );

  function send(
    form: HTMLFormElement,
    request: (draft: Record<string, unknown>) => ReviewItemRequest,
    button: HTMLElement | null,
  ) {
    const result = readDraft(fields, new FormData(form));
    if (!result.ok) {
      setProblem({ key: result.key, error: result.error });
      const control = form.elements.namedItem(result.key);
      if (control instanceof HTMLElement) control.focus();
      return;
    }
    setProblem(null);
    void onAct(request(result.draft), button);
  }

  return (
    <form
      aria-label={`Edit ${draftTitle(item)}`}
      noValidate
      onInput={() => setProblem(null)}
      onSubmit={(event) => {
        event.preventDefault();
        const submitter =
          event.nativeEvent instanceof SubmitEvent
            ? event.nativeEvent.submitter
            : null;
        send(
          event.currentTarget,
          (normalizedDraft) => ({ kind: "save-draft", normalizedDraft }),
          submitter,
        );
      }}
    >
      <p className={`mb-2 ${sectionLabelClass}`}>Edit draft</p>
      <div className="grid gap-3">
        {fields.map((field) => {
          const error = problem?.key === field.key ? problem.error : null;
          switch (field.kind) {
            case "fixed":
              return (
                <ReadOnlyField
                  key={field.key}
                  label={field.label}
                  value={field.shown}
                />
              );
            case "list":
              return (
                <TextAreaField
                  key={field.key}
                  label={field.label}
                  name={field.key}
                  defaultValue={field.initial}
                />
              );
            default:
              return (
                <Field
                  key={field.key}
                  label={field.label}
                  name={field.key}
                  required={false}
                  type={
                    field.kind === "chicago-time"
                      ? "datetime-local"
                      : field.kind === "number"
                        ? "number"
                        : "text"
                  }
                  defaultValue={field.initial}
                  error={error}
                />
              );
          }
        })}
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        <Button type="submit" disabled={action !== undefined}>
          {action === "save-draft" ? "Saving…" : "Save draft"}
        </Button>
        <Button
          disabled={action !== undefined}
          onClick={(event) => {
            const form = event.currentTarget.form;
            if (!form) return;
            send(
              form,
              (editedDraft) => ({ kind: "approve-with-edits", editedDraft }),
              event.currentTarget,
            );
          }}
        >
          {action === "approve-with-edits" ? "Approving…" : "Approve with edits"}
        </Button>
      </div>
    </form>
  );
}

function ReadOnlyDraft({ item }: { item: ReviewItemRecord }) {
  const rows = Object.entries(item.normalizedDraft).flatMap(([key, value]) => {
    const text = formatDraftField(key, value);
    return text === null ? [] : [{ key, label: draftFieldLabel(key), text }];
  });
  return (
    <div>
      <p className={`mb-2 ${sectionLabelClass}`}>Draft</p>
      <dl className="grid gap-2">
        {rows.map(({ key, label, text }) => (
          <div key={key}>
            <dt className={sectionLabelClass}>{label}</dt>
            <dd className="break-words text-body text-ink">{text}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

function FieldChanges({
  item,
  selected,
  onToggleField,
}: {
  item: ReviewItemRecord;
  selected: string[];
  onToggleField(field: string): void;
}) {
  const diffs = Object.entries(item.fieldDiffs ?? {});
  if (diffs.length === 0) return null;
  const selectable = item.status === "pending" && item.lane === "proposed-update";

  return (
    <div className="mt-4">
      <p className={sectionLabelClass}>Field changes</p>
      <ul className="mt-2 space-y-2">
        {diffs.map(([field, diff]) => {
          const label = draftFieldLabel(field);
          const current = formatDraftField(field, diff.current) ?? "None";
          const proposed = formatDraftField(field, diff.proposed) ?? "None";
          return (
            <li key={field} className="break-words text-meta text-ink-dim">
              {selectable ? (
                <Chip
                  pressed={selected.includes(field)}
                  checked={selected.includes(field)}
                  onChange={() => onToggleField(field)}
                >
                  <span className="block">
                    <span className="block">{label} </span>
                    <span className={changeValueClass}>Now: {current} </span>
                    <span className={changeValueClass}>Proposed: {proposed}</span>
                  </span>
                </Chip>
              ) : (
                <span>
                  {label}: {current} → {proposed}
                </span>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function Evidence({ item }: { item: ReviewItemRecord }) {
  const entries = evidenceEntries(item);
  return (
    <div className="mt-4">
      <p className={sectionLabelClass}>Evidence</p>
      {entries.length === 0 ? (
        <p className="mt-1 text-meta text-ink-dim">
          No evidence links for this item.
        </p>
      ) : (
        <ul className="mt-1 space-y-1">
          {entries.map((entry, index) => (
            <li key={index} className="break-words text-meta text-ink-dim">
              {entry.kind === "link" ? (
                <a
                  href={entry.url}
                  title={entry.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center font-sans text-meta text-signal underline decoration-rule-strong underline-offset-4 transition-colors duration-150 hover:text-ink pointer-coarse:min-h-11"
                >
                  {entry.label}
                </a>
              ) : (
                entry.value
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function ReviewItemDetail({
  id,
  item,
  selectedFields,
  onToggleField,
  action,
  onAct,
}: {
  id: string;
  item: ReviewItemRecord;
  selectedFields: string[];
  onToggleField(field: string): void;
  action: ReviewItemAction | undefined;
  onAct(request: ReviewItemRequest, button: HTMLElement | null): Promise<boolean>;
}) {
  return (
    <div
      id={id}
      role="region"
      aria-label={`Details for ${draftTitle(item)}`}
      className="mt-3 border-t border-rule pt-3"
    >
      {item.status === "pending" ? (
        <EditableDraft item={item} action={action} onAct={onAct} />
      ) : (
        <ReadOnlyDraft item={item} />
      )}
      <FieldChanges
        item={item}
        selected={selectedFields}
        onToggleField={onToggleField}
      />
      <Evidence item={item} />
    </div>
  );
}
