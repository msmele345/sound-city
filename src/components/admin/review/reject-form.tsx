"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";

import { Button } from "@/components/ui/button";

import { Field } from "../form-primitives";
import { keepFocusAfterFailure } from "./action-focus";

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
  const [error, setError] = useState<string | null>(null);
  const reasonRef = useRef<HTMLInputElement>(null);
  const rejectRef = useRef<HTMLButtonElement>(null);
  const returnFocus = useRef(false);

  useEffect(() => {
    if (open) {
      reasonRef.current?.focus();
    } else if (returnFocus.current) {
      returnFocus.current = false;
      rejectRef.current?.focus();
    }
  }, [open]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const confirm = event.nativeEvent instanceof SubmitEvent
      ? event.nativeEvent.submitter
      : null;
    const reason = String(form.get("reason") ?? "").trim();
    const notes = String(form.get("notes") ?? "").trim();
    if (!reason) {
      setError("Enter a reason for rejecting this item.");
      reasonRef.current?.focus();
      return;
    }
    setError(null);
    if (await onReject(reason, notes || undefined)) {
      setOpen(false);
    } else if (confirm instanceof HTMLElement) {
      keepFocusAfterFailure(confirm);
    }
  }

  function cancel() {
    returnFocus.current = true;
    setError(null);
    setOpen(false);
  }

  if (!open) {
    return (
      <Button ref={rejectRef} disabled={busy} onClick={() => setOpen(true)}>
        Reject
      </Button>
    );
  }

  return (
    <form
      noValidate
      onSubmit={handleSubmit}
      onInput={() => setError(null)}
      className="grid basis-full gap-3 border border-rule p-3 sm:max-w-md"
      aria-label="Reject review item"
    >
      <Field label="Reason" name="reason" error={error} inputRef={reasonRef} />
      <Field label="Notes" name="notes" required={false} />
      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={busy}>
          {pending ? "Rejecting…" : "Confirm"}
        </Button>
        <Button disabled={busy} onClick={cancel}>
          Cancel
        </Button>
      </div>
    </form>
  );
}
