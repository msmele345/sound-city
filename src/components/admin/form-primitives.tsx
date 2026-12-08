"use client";

import {
  useEffect,
  useId,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
  type ReactNode,
  type Ref,
} from "react";

import { Button } from "@/components/ui/button";
import { Chip } from "@/components/ui/chip";
import { SegmentedControl } from "@/components/ui/segmented-control";

export function formValue(form: FormData, name: string) {
  return String(form.get(name) ?? "");
}

export function formNumber(form: FormData, name: string) {
  const value = formValue(form, name);
  return value ? Number(value) : null;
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

// Unlayered `font: inherit` on form controls beats layered utilities, so the
// value's family and size are marked important: values read as sentence-case
// sans at 16px (no zoom on phones), never the label's uppercase mono.
const controlClass =
  "mt-2 block min-h-9 w-full border border-rule bg-bg px-3 py-2 font-sans! text-body! normal-case tracking-normal text-ink pointer-coarse:min-h-11 aria-invalid:border-rule-strong";

const labelClass =
  "block font-mono text-label uppercase tracking-[0.16em] text-ink-faint";

type FieldControlProps = {
  "aria-invalid"?: true;
  "aria-describedby"?: string;
};

/**
 * A label wrapping its control, with an optional error under it that the
 * control is described by. Every admin field renders through this.
 */
function FieldFrame({
  label,
  error,
  children,
}: {
  label: string;
  /** A problem with this field, shown under it and read with it. */
  error?: string | null;
  children(control: FieldControlProps): ReactNode;
}) {
  const errorId = useId();
  return (
    <div>
      <label className={labelClass}>
        {label}
        {children({
          "aria-invalid": error ? true : undefined,
          "aria-describedby": error ? errorId : undefined,
        })}
      </label>
      {error ? (
        <p id={errorId} className="mt-2 text-meta text-ink">
          {error}
        </p>
      ) : null}
    </div>
  );
}

/** A text, number, date, or date-time input. */
export function Field({
  label,
  name,
  defaultValue,
  required = true,
  type = "text",
  error,
  inputRef,
  onInput,
  onKeyDown,
}: {
  label: string;
  name: string;
  defaultValue?: string | number;
  required?: boolean;
  type?: "text" | "number" | "date" | "datetime-local";
  error?: string | null;
  inputRef?: Ref<HTMLInputElement>;
  onInput?(): void;
  onKeyDown?(event: KeyboardEvent<HTMLInputElement>): void;
}) {
  return (
    <FieldFrame label={label} error={error}>
      {(control) => (
        <input
          {...control}
          ref={inputRef}
          name={name}
          required={required}
          type={type}
          defaultValue={defaultValue}
          onInput={onInput}
          onKeyDown={onKeyDown}
          className={controlClass}
        />
      )}
    </FieldFrame>
  );
}

type SelectOption = string | { value: string; label: string };

export function SelectField({
  label,
  name,
  options,
  defaultValue,
  placeholder,
  error,
}: {
  label: string;
  name: string;
  options: readonly SelectOption[];
  defaultValue?: string;
  /**
   * Adds an empty first choice with this text and requires a real choice.
   * Submitting without one shows the text as the error: "Choose a venue."
   */
  placeholder?: string;
  error?: string | null;
}) {
  const [unchosen, setUnchosen] = useState(false);
  return (
    <FieldFrame label={label} error={error ?? (unchosen ? `${placeholder}.` : null)}>
      {(control) => (
        <select
          {...control}
          name={name}
          required={placeholder !== undefined}
          onInvalid={() => setUnchosen(true)}
          onChange={() => setUnchosen(false)}
          defaultValue={defaultValue ?? (placeholder !== undefined ? "" : undefined)}
          className={controlClass}
        >
          {placeholder !== undefined ? <option value="">{placeholder}</option> : null}
          {options.map((option) => {
            const { value, label: text } =
              typeof option === "string" ? { value: option, label: option } : option;
            return (
              <option key={value} value={value}>
                {text}
              </option>
            );
          })}
        </select>
      )}
    </FieldFrame>
  );
}

export function SegmentedField<Value extends string>({
  label,
  name,
  options,
  defaultValue,
}: {
  label: string;
  name: string;
  options: readonly { value: Value; label: string }[];
  defaultValue: Value;
}) {
  const [value, setValue] = useState(defaultValue);
  return (
    <div className="sm:col-span-2">
      <SegmentedControl<Value>
        label={label}
        name={name}
        value={value}
        options={options}
        onChange={setValue}
      />
    </div>
  );
}

/** A checkbox shown as a chip. Checked, it sends "on" under `name`. */
export function ToggleChipField({
  label,
  name,
  defaultChecked = false,
}: {
  label: string;
  name: string;
  defaultChecked?: boolean;
}) {
  const [checked, setChecked] = useState(defaultChecked);
  return (
    <div className="flex items-end">
      <Chip
        name={name}
        pressed={checked}
        checked={checked}
        onChange={(event) => setChecked(event.target.checked)}
      >
        {label}
      </Chip>
    </div>
  );
}

/** A labelled value the maintainer cannot change. */
export function ReadOnlyField({ label, value }: { label: string; value: string }) {
  return (
    <dl>
      <dt className={labelClass}>{label}</dt>
      <dd className="mt-2 font-sans text-body normal-case tracking-normal text-ink">
        {value}
      </dd>
    </dl>
  );
}

export function TextAreaField({
  label,
  name,
  defaultValue,
  error,
}: {
  label: string;
  name: string;
  defaultValue?: string;
  error?: string | null;
}) {
  return (
    <FieldFrame label={label} error={error}>
      {(control) => (
        <textarea
          {...control}
          name={name}
          defaultValue={defaultValue}
          className={`${controlClass} min-h-24`}
        />
      )}
    </FieldFrame>
  );
}

/**
 * A button that shows and hides the panel after it. A closed panel stays in
 * the page (hidden), so anything typed into it survives closing.
 */
export function Disclosure({
  label,
  open,
  onToggle,
  buttonRef,
  children,
}: {
  label: ReactNode;
  open: boolean;
  onToggle(): void;
  buttonRef?: Ref<HTMLButtonElement>;
  children: ReactNode;
}) {
  const panelId = useId();
  return (
    <div>
      {/* Amber is reserved for the signal, so the open state is a glyph. */}
      <Button
        ref={buttonRef}
        aria-expanded={open}
        aria-controls={panelId}
        onClick={onToggle}
      >
        {label}
        <span aria-hidden="true" className="ml-3 inline-block w-2 text-ink">
          {open ? "−" : "+"}
        </span>
      </Button>
      <div id={panelId} hidden={!open}>
        {children}
      </div>
    </div>
  );
}

export function FormGrid({ children }: { children: ReactNode }) {
  return <div className="grid gap-4 sm:grid-cols-2">{children}</div>;
}

/** A submit button that is disabled and says so while its request runs. */
export function SubmitButton({
  children,
  pending = false,
  pendingLabel,
  buttonRef,
}: {
  children: ReactNode;
  pending?: boolean;
  /** Shown while pending, e.g. "Creating…". */
  pendingLabel?: string;
  buttonRef?: Ref<HTMLButtonElement>;
}) {
  return (
    <Button ref={buttonRef} type="submit" disabled={pending}>
      {pending && pendingLabel ? pendingLabel : children}
    </Button>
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

/**
 * After a delete, focus goes to the heading that names the nearest section
 * still on the page: the record's list, or the one around it if the whole
 * section went with the record. Headings take focus with tabIndex -1.
 */
function sectionHeadingAfter(from: HTMLElement) {
  const headings: HTMLElement[] = [];
  for (
    let section = from.closest("section");
    section;
    section = section.parentElement?.closest("section") ?? null
  ) {
    const id = section.getAttribute("aria-labelledby");
    const heading = id ? document.getElementById(id) : null;
    if (heading) headings.push(heading);
  }
  // The reload that drops the record may not be on screen yet when the
  // delete resolves, so the heading is chosen on the next frame.
  return () =>
    requestAnimationFrame(() =>
      headings.find((heading) => heading.isConnected)?.focus(),
    );
}

/**
 * Delete in two steps, in place: Delete opens Confirm delete and Cancel,
 * with focus on Cancel. Nothing is sent until Confirm delete is pressed.
 */
export function DeleteConfirm({
  recordLabel,
  onDelete,
}: {
  /** The record's name, e.g. "smartbar". Named in each button and the warning. */
  recordLabel: string;
  /** Sends the delete. Resolves true once the record is gone. */
  onDelete(): Promise<boolean>;
}) {
  const [confirming, setConfirming] = useState(false);
  const [pending, setPending] = useState(false);
  // State lags a fast second press; the ref does not.
  const pendingRef = useRef(false);
  const warningId = useId();
  const deleteRef = useRef<HTMLButtonElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  const confirmRef = useRef<HTMLButtonElement>(null);
  // Focus moves only when the maintainer opened or closed the confirmation,
  // never on first render.
  const moveFocusRef = useRef(false);

  useEffect(() => {
    if (!moveFocusRef.current) return;
    moveFocusRef.current = false;
    (confirming ? cancelRef : deleteRef).current?.focus();
  }, [confirming]);

  function toggle(next: boolean) {
    if (pendingRef.current) return;
    moveFocusRef.current = true;
    setConfirming(next);
  }

  async function confirm(button: HTMLElement) {
    if (pendingRef.current) return;
    // Found now: once the delete lands, this row is gone.
    const focusAfterDelete = sectionHeadingAfter(button);
    pendingRef.current = true;
    setPending(true);
    let deleted = false;
    try {
      deleted = await onDelete();
    } finally {
      pendingRef.current = false;
      setPending(false);
    }
    if (deleted) {
      focusAfterDelete();
    } else if (!document.activeElement || document.activeElement === document.body) {
      // Disabling the pressed button dropped focus to the page. Once it is
      // enabled again, put focus back on it so the delete can be retried.
      requestAnimationFrame(() => confirmRef.current?.focus());
    }
  }

  if (!confirming) {
    return (
      <Button
        ref={deleteRef}
        aria-label={`Delete ${recordLabel}`}
        onClick={() => toggle(true)}
      >
        Delete
      </Button>
    );
  }

  return (
    <div
      role="group"
      aria-labelledby={warningId}
      className="flex flex-wrap items-center gap-2"
      onKeyDown={(event) => {
        if (event.key === "Escape") {
          event.preventDefault();
          toggle(false);
        }
      }}
    >
      <p
        id={warningId}
        className="basis-full font-sans text-meta normal-case tracking-normal text-ink"
      >
        Delete {recordLabel}? This cannot be undone.
      </p>
      <Button
        ref={confirmRef}
        aria-label={`${pending ? "Deleting…" : "Confirm delete"} ${recordLabel}`}
        aria-describedby={warningId}
        disabled={pending}
        onClick={(event) => void confirm(event.currentTarget)}
      >
        {pending ? "Deleting…" : "Confirm delete"}
      </Button>
      <Button
        ref={cancelRef}
        aria-label={`Cancel deleting ${recordLabel}`}
        aria-describedby={warningId}
        disabled={pending}
        onClick={() => toggle(false)}
      >
        Cancel
      </Button>
    </div>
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
        tabIndex={-1}
        className="scroll-mt-24 font-display text-2xl uppercase leading-none text-ink sm:text-3xl"
      >
        {title}
      </h2>
      <span className="font-mono text-label uppercase tracking-[0.18em] text-ink-faint">
        {index}
      </span>
    </div>
  );
}
