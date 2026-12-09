import { chicagoInputValue, chicagoStartToUtc } from "@/lib/chicago-time";

import { draftFieldLabel, formatDraftField } from "./format";

/**
 * How the draft editor shows one stored value. A field the maintainer does not
 * change is sent back exactly as stored; only a changed field is converted
 * from its text.
 */
export type DraftField =
  | {
      kind: "chicago-time" | "list" | "number" | "text";
      key: string;
      label: string;
      original: unknown;
      /** The text the input starts with. */
      initial: string;
    }
  | { kind: "fixed"; key: string; label: string; original: unknown; shown: string };

function isStringList(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((entry) => typeof entry === "string");
}

function draftField(key: string, original: unknown): DraftField {
  const label = draftFieldLabel(key);
  if (
    key === "startsAt" &&
    typeof original === "string" &&
    chicagoInputValue(original) !== ""
  ) {
    return {
      kind: "chicago-time",
      key,
      label: `${label} (Chicago time)`,
      original,
      initial: chicagoInputValue(original),
    };
  }
  if (isStringList(original)) {
    return { kind: "list", key, label, original, initial: original.join("\n") };
  }
  if (typeof original === "number") {
    return { kind: "number", key, label, original, initial: String(original) };
  }
  if (typeof original === "string" || original === null || original === undefined) {
    return { kind: "text", key, label, original, initial: original ?? "" };
  }
  return {
    kind: "fixed",
    key,
    label,
    original,
    shown: formatDraftField(key, original) ?? "None",
  };
}

export function draftFields(draft: Record<string, unknown>): DraftField[] {
  return Object.entries(draft).map(([key, value]) => draftField(key, value));
}

export type ReadDraftResult =
  | { ok: true; draft: Record<string, unknown> }
  | { ok: false; key: string; error: string };

function changedValue(
  field: Exclude<DraftField, { kind: "fixed" }>,
  text: string,
): { ok: true; value: unknown } | { ok: false; error: string } {
  switch (field.kind) {
    case "chicago-time": {
      const result = chicagoStartToUtc(text, field.original as string);
      return result.ok
        ? { ok: true, value: result.startsAt }
        : { ok: false, error: result.error };
    }
    case "list":
      return {
        ok: true,
        value: text
          .split("\n")
          .map((line) => line.trim())
          .filter((line) => line !== ""),
      };
    case "number": {
      if (text.trim() === "") return { ok: true, value: null };
      const value = Number(text);
      return Number.isFinite(value)
        ? { ok: true, value }
        : { ok: false, error: "Enter a number." };
    }
    case "text":
      return { ok: true, value: text };
  }
}

export function readDraft(fields: DraftField[], form: FormData): ReadDraftResult {
  const draft: Record<string, unknown> = {};
  for (const field of fields) {
    if (field.kind === "fixed") {
      draft[field.key] = field.original;
      continue;
    }
    const text = String(form.get(field.key) ?? "");
    // Compare lines, not raw text: a browser may normalize textarea newlines.
    const unchanged = text.replace(/\r\n/g, "\n") === field.initial;
    if (unchanged) {
      draft[field.key] = field.original;
      continue;
    }
    const result = changedValue(field, text);
    if (!result.ok) return { ok: false, key: field.key, error: result.error };
    draft[field.key] = result.value;
  }
  return { ok: true, draft };
}
