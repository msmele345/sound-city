"use client";

import { useState, type FormEvent } from "react";

import { Button } from "@/components/ui/button";

import { Field } from "../form-primitives";

export function RejectButton({
  onReject,
}: {
  onReject(reason: string, notes?: string): void;
}) {
  const [open, setOpen] = useState(false);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const reason = String(form.get("reason") ?? "").trim();
    const notes = String(form.get("notes") ?? "").trim();
    if (!reason) return;
    onReject(reason, notes || undefined);
    setOpen(false);
  }

  if (!open) {
    return <Button onClick={() => setOpen(true)}>Reject</Button>;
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
        <Button type="submit">Confirm</Button>
        <Button onClick={() => setOpen(false)}>Cancel</Button>
      </div>
    </form>
  );
}
