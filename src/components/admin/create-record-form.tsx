"use client";

import { useRef, useState, type FormEvent, type ReactNode } from "react";

import { Disclosure, SubmitButton } from "./form-primitives";

/**
 * A create form behind a disclosure button that starts closed. A create that
 * lands clears the form, closes it, and puts focus back on its button. One
 * that fails leaves the form open with everything entered, ready to resend.
 */
export function CreateRecordForm({
  openLabel,
  formLabel,
  onSubmit,
  children,
}: {
  /** The disclosure button, e.g. "New venue". */
  openLabel: string;
  /** The form's accessible name, e.g. "Create venue". */
  formLabel: string;
  /**
   * Sends the create. Resolves true once the record is saved; returns nothing
   * when the form refused its own input before sending.
   */
  onSubmit(form: FormData): Promise<boolean> | void;
  children: ReactNode;
}) {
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
    let created = false;
    try {
      created = await request;
    } finally {
      pendingRef.current = false;
      setPending(false);
    }

    if (created) {
      form.reset();
      setOpen(false);
      toggleRef.current?.focus();
    } else if (!document.activeElement || document.activeElement === document.body) {
      // Disabling the pressed button dropped focus to the page. Once it is
      // enabled again, put focus back on it so the form can be resent.
      requestAnimationFrame(() => submitRef.current?.focus());
    }
  }

  return (
    <div className="py-3">
      <Disclosure
        label={openLabel}
        open={open}
        onToggle={() => setOpen((current) => !current)}
        buttonRef={toggleRef}
      >
        <form aria-label={formLabel} className="mt-4 pb-3" onSubmit={submit}>
          {children}
          <div className="mt-6">
            <SubmitButton
              pending={pending}
              pendingLabel="Creating…"
              buttonRef={submitRef}
            >
              Create
            </SubmitButton>
          </div>
        </form>
      </Disclosure>
    </div>
  );
}
