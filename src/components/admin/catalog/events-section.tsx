"use client";

import { useRef, useState } from "react";

import {
  confirmDelete,
  Field,
  FormGrid,
  formValue,
  handleFormSubmit,
} from "../form-primitives";
import { Button } from "@/components/ui/button";
import { formatChicagoDateTime } from "@/components/ui/format";
import { SourceTrustLine } from "@/components/ui/source-trust-line";
import {
  chicagoInputValue,
  chicagoStartToUtc,
  parseStartsAt,
} from "@/lib/chicago-time";

import {
  csv,
  ProvenanceFields,
  provenanceFromForm,
} from "./form-primitives";
import type { CreateEventInput, EventRecord, UpdateEventInput } from "./types";

export function CreateEventForm({
  onCreate,
}: {
  onCreate: (input: CreateEventInput) => Promise<boolean>;
}) {
  const startField = useChicagoStart();

  return (
    <form
      aria-label="Create event"
      className="border-b border-rule pb-6"
      onSubmit={handleFormSubmit((form) => {
        const startsAt = startField.readUtc(form);
        if (startsAt === null) return;
        return onCreate({
          citySlug: "chicago",
          title: formValue(form, "title"),
          slug: formValue(form, "slug"),
          startsAt,
          venueSlug: formValue(form, "venueSlug"),
          artistSlugs: csv(formValue(form, "artistSlugs")),
          styles: csv(formValue(form, "styles")),
          source: provenanceFromForm(form),
        });
      })}
    >
      <h3 className="font-display text-2xl uppercase leading-none text-ink">
        Event
      </h3>
      <FormGrid>
        <Field label="Event title" name="title" />
        <Field label="Event slug" name="slug" />
        <Field {...startField.fieldProps} />
        <Field label="Venue slug" name="venueSlug" />
        <Field label="Artist slugs" name="artistSlugs" />
        <Field label="Styles" name="styles" />
        <ProvenanceFields />
      </FormGrid>
      <div className="mt-4">
        <Button type="submit">Create</Button>
      </div>
    </form>
  );
}

export function EventsList({
  events,
  loaded,
  onUpdate,
  onDelete,
}: {
  events: EventRecord[];
  loaded: boolean;
  onUpdate: (id: string, input: UpdateEventInput) => Promise<boolean>;
  onDelete: (id: string) => Promise<boolean>;
}) {
  return (
    <section aria-labelledby="events-heading">
      <h2
        id="events-heading"
        className="font-display text-2xl uppercase leading-none text-ink"
      >
        Events
      </h2>
      {loaded && events.length === 0 ? (
        <p className="mt-2 text-body text-ink-dim">No events yet.</p>
      ) : null}
      <ol className="mt-2">
        {events.map((event) => (
          <EventRecordRow
            key={event.id}
            event={event}
            onUpdate={onUpdate}
            onDelete={onDelete}
          />
        ))}
      </ol>
    </section>
  );
}

function EventRecordRow({
  event,
  onUpdate,
  onDelete,
}: {
  event: EventRecord;
  onUpdate: (id: string, input: UpdateEventInput) => Promise<boolean>;
  onDelete: (id: string) => Promise<boolean>;
}) {
  const startField = useChicagoStart(event.startsAt);
  const startsAt = parseStartsAt(event.startsAt);

  return (
    <li
      aria-label={`${event.title} event record`}
      className="border-b border-rule py-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="font-display text-xl uppercase text-ink">
            {event.title}
          </h3>
          {startsAt ? (
            <p className="mt-1 font-mono text-label uppercase tracking-[0.14em] text-ink-dim">
              <time dateTime={startsAt.toISOString()}>
                {formatChicagoDateTime(event.startsAt)}
              </time>
            </p>
          ) : (
            <p className="mt-1 text-meta text-ink-dim">Start time unknown</p>
          )}
          <p className="font-mono text-label uppercase tracking-[0.14em] text-ink-faint">
            {event.venue.name} /{" "}
            {event.artists.map((artist) => artist.name).join(", ")}
          </p>
        </div>
        <Button
          onClick={() => {
            if (confirmDelete(event.title)) {
              void onDelete(event.id);
            }
          }}
        >
          Delete
        </Button>
      </div>
      <SourceTrustLine source={event.source} />
      <details className="mt-3">
        <summary className="pressable flex min-h-9 w-fit cursor-pointer items-center py-2.5 font-mono text-label uppercase tracking-[0.14em] text-signal pointer-coarse:min-h-11 pointer-coarse:py-3.5">
          Edit
        </summary>
        <form
          key={event.startsAt}
          aria-label={`Edit ${event.title}`}
          className="mt-3"
          onSubmit={handleFormSubmit((form) => {
            const startsAt = startField.readUtc(form);
            if (startsAt === null) return;
            return onUpdate(event.id, {
              title: formValue(form, "title"),
              startsAt,
              venueSlug: formValue(form, "venueSlug"),
              artistSlugs: csv(formValue(form, "artistSlugs")),
              styles: csv(formValue(form, "styles")),
              source: provenanceFromForm(form),
            });
          })}
        >
          <FormGrid>
            <Field
              label="Event title"
              name="title"
              defaultValue={event.title}
            />
            <Field {...startField.fieldProps} />
            <Field
              label="Venue slug"
              name="venueSlug"
              defaultValue={event.venue.slug}
            />
            <Field
              label="Artist slugs"
              name="artistSlugs"
              defaultValue={event.artists
                .map((artist) => artist.slug)
                .join(", ")}
            />
            <Field
              label="Styles"
              name="styles"
              defaultValue={event.styles.join(", ")}
            />
            <ProvenanceFields provenance={event.source} />
          </FormGrid>
          <div className="mt-4">
            <Button type="submit">Save changes</Button>
          </div>
        </form>
      </details>
    </li>
  );
}

/**
 * The start-time field, in Chicago time. `readUtc` gives the UTC timestamp to
 * send, or null after showing why the entered time cannot be used.
 */
function useChicagoStart(original?: string) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [error, setError] = useState<string | null>(null);

  function readUtc(form: FormData) {
    const result = chicagoStartToUtc(formValue(form, "startsAt"), original);
    if (!result.ok) {
      setError(result.error);
      inputRef.current?.focus();
      return null;
    }
    setError(null);
    return result.startsAt;
  }

  return {
    readUtc,
    fieldProps: {
      label: "Starts at (Chicago time)",
      name: "startsAt",
      type: "datetime-local",
      defaultValue: original ? chicagoInputValue(original) : undefined,
      error,
      inputRef,
      onInput: () => setError(null),
    },
  };
}
