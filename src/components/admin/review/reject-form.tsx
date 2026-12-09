"use client";

import { useState, type FormEvent } from "react";

import { Button } from "@/components/ui/button";

import { Field } from "../form-primitives";

export function RejectButton({
  pending,
  busy,
  onReject,
}: {
  pending: boolean;
  /** Another request for this item is in flight. */
  busy: boolean;
  onReject(reason: string, notes?: string): Promise<boolean>;
}) {
  const [open, setOpen] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const reason = String(form.get("reason") ?? "").trim();
    const notes = String(form.get("notes") ?? "").trim();
    if (!reason) return;
    if (await onReject(reason, notes || undefined)) setOpen(false);
  }

  if (!open) {
    return (
      <Button disabled={busy} onClick={() => setOpen(true)}>
        Reject
      </Button>
    );
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="grid gap-3 border border-rule p-3"
      aria-label="Reject review item"
    >
      <Field label="Reason" name="reason" />
      <Field label="Notes" name="notes" required={false} />
      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={busy}>
          {pending ? "Rejecting…" : "Confirm"}
        </Button>
        <Button disabled={busy} onClick={() => setOpen(false)}>
          Cancel
        </Button>
      </div>
    </form>
  );
}
