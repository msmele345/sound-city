"use client";

import { useRef, useState, type FormEvent, type ReactNode } from "react";

import { Disclosure, SubmitButton } from "./form-primitives";

/**
 * Sends the form. Resolves true once the record is saved; returns nothing
 * when the form refused its own input before sending.
 */
type SubmitRecord = (form: FormData) => Promise<boolean> | void;

/**
 * A form behind a disclosure button. A save that lands resets the form to
 * its defaults, closes it, and puts focus back on its button. One that fails
 * leaves the form open with everything entered, ready to resend. While a save
 * runs, the submit button says so and no second request is sent.
 */
function RecordFormDisclosure({
  toggleLabel,
  formLabel,
  submitLabel,
  pendingLabel,
  unavailable,
  onSubmit,
  children,
}: {
  toggleLabel: ReactNode;
  formLabel: string;
  submitLabel: string;
  pendingLabel: string;
  /** Shown in place of the form when it cannot be filled in yet. */
  unavailable?: string;
  onSubmit: SubmitRecord;
  children: ReactNode;
}) {
  const [resetKey, setResetKey] = useState(0);
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);
  // State lags a fast second click or Enter; the ref does not.
  const pendingRef = useRef(false);
  const toggleRef = useRef<HTMLButtonElement>(null);
  const submitRef = useRef<HTMLButtonElement>(null);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pendingRef.current) return;
    const form = event.currentTarget;

    const request = onSubmit(new FormData(form));
    if (!request) return;

    pendingRef.current = true;
    setPending(true);
    let saved = false;
    try {
      saved = await request;
    } finally {
      pendingRef.current = false;
      setPending(false);
    }

    if (saved) {
      // Back to the defaults: empty for a create, the saved record for an
      // edit (its defaults follow the reloaded record). Remounting also
      // resets pickers that keep their choice in React state.
      setResetKey((key) => key + 1);
      setOpen(false);
      toggleRef.current?.focus();
    } else if (!document.activeElement || document.activeElement === document.body) {
      // Disabling the pressed button dropped focus to the page. Once it is
      // enabled again, put focus back on it so the form can be resent.
      requestAnimationFrame(() => submitRef.current?.focus());
    }
  }

  return (
    <Disclosure
      label={toggleLabel}
      open={open}
      onToggle={() => setOpen((current) => !current)}
      buttonRef={toggleRef}
    >
      {unavailable ? (
        <p className="mt-4 pb-3 text-body text-ink-dim">{unavailable}</p>
      ) : (
        <form
          key={resetKey}
          aria-label={formLabel}
          className="mt-4 pb-3"
          onSubmit={submit}
        >
          {children}
          <div className="mt-6">
            <SubmitButton
              pending={pending}
              pendingLabel={pendingLabel}
              buttonRef={submitRef}
            >
              {submitLabel}
            </SubmitButton>
          </div>
        </form>
      )}
    </Disclosure>
  );
}

/** A create form behind a disclosure button that starts closed. */
export function CreateRecordForm({
  openLabel,
  formLabel,
  unavailable,
  onSubmit,
  children,
}: {
  /** The disclosure button, e.g. "New venue". */
  openLabel: string;
  /** The form's accessible name, e.g. "Create venue". */
  formLabel: string;
  /** Shown in place of the form when it cannot be filled in yet. */
  unavailable?: string;
  onSubmit: SubmitRecord;
  children: ReactNode;
}) {
  return (
    <div className="py-3">
      <RecordFormDisclosure
        toggleLabel={openLabel}
        formLabel={formLabel}
        submitLabel="Create"
        pendingLabel="Creating…"
        unavailable={unavailable}
        onSubmit={onSubmit}
      >
        {children}
      </RecordFormDisclosure>
    </div>
  );
}

/**
 * An edit form for one record, behind an Edit button that starts closed. The
 * button reads "Edit" and is named for the record ("Edit smartbar").
 */
export function EditRecordForm({
  recordLabel,
  onSubmit,
  children,
}: {
  /** The record's name, e.g. "smartbar". */
  recordLabel: string;
  onSubmit: SubmitRecord;
  children: ReactNode;
}) {
  return (
    <div className="mt-3">
      <RecordFormDisclosure
        toggleLabel={
          <>
            Edit <span className="sr-only">{recordLabel}</span>
          </>
        }
        formLabel={`Edit ${recordLabel}`}
        submitLabel="Save changes"
        pendingLabel="Saving…"
        onSubmit={onSubmit}
      >
        {children}
      </RecordFormDisclosure>
    </div>
  );
}
