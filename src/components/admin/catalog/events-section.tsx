"use client";

import { useRef, useState } from "react";

import { CreateRecordForm, EditRecordForm } from "../record-form";
import {
  confirmDelete,
  Field,
  FormGrid,
  formValue,
  SelectField,
} from "../form-primitives";
import { Button } from "@/components/ui/button";
import { formatChicagoDateTime } from "@/components/ui/format";
import { SourceTrustLine } from "@/components/ui/source-trust-line";
import {
  chicagoInputValue,
  chicagoStartToUtc,
  parseStartsAt,
} from "@/lib/chicago-time";

import { ArtistPicker, useArtistSlugs } from "./artist-picker";
import { csv, ProvenanceFields, provenanceFromForm } from "./form-primitives";
import type {
  ArtistRecord,
  CreateEventInput,
  EventRecord,
  UpdateEventInput,
  VenueRecord,
} from "./types";

type Venues = readonly Pick<VenueRecord, "name" | "slug">[];
type Artists = readonly Pick<ArtistRecord, "name" | "slug">[];

function venueOptions(venues: Venues) {
  return venues.map((venue) => ({ value: venue.slug, label: venue.name }));
}

function missingRecords(venues: Venues, artists: Artists) {
  if (venues.length === 0 && artists.length === 0) {
    return "Create a venue and an artist before adding an event.";
  }
  if (venues.length === 0) return "Create a venue before adding an event.";
  if (artists.length === 0) return "Create an artist before adding an event.";
  return undefined;
}

export function CreateEventForm({
  venues,
  artists,
  onCreate,
}: {
  venues: Venues;
  artists: Artists;
  onCreate: (input: CreateEventInput) => Promise<boolean>;
}) {
  const startField = useChicagoStart();
  const artistField = useArtistSlugs();

  return (
    <CreateRecordForm
      openLabel="New event"
      formLabel="Create event"
      unavailable={missingRecords(venues, artists)}
      onSubmit={(form) => {
        const startsAt = startField.readUtc(form);
        const artistSlugs = artistField.readSlugs(form);
        if (startsAt === null || artistSlugs === null) return;
        return onCreate({
          citySlug: "chicago",
          title: formValue(form, "title"),
          slug: formValue(form, "slug"),
          startsAt,
          venueSlug: formValue(form, "venueSlug"),
          artistSlugs,
          styles: csv(formValue(form, "styles")),
          source: provenanceFromForm(form),
        });
      }}
    >
      <FormGrid>
        <Field label="Event title" name="title" />
        <Field label="Event slug" name="slug" />
        <Field {...startField.fieldProps} />
        <SelectField
          label="Venue"
          name="venueSlug"
          options={venueOptions(venues)}
          placeholder="Choose a venue"
        />
        <ArtistPicker artists={artists} {...artistField.pickerProps} />
        <Field label="Styles" name="styles" />
        <ProvenanceFields />
      </FormGrid>
    </CreateRecordForm>
  );
}

export function EventsList({
  events,
  venues,
  artists,
  loaded,
  onUpdate,
  onDelete,
}: {
  events: EventRecord[];
  venues: Venues;
  artists: Artists;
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
            venues={venues}
            artists={artists}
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
  venues,
  artists,
  onUpdate,
  onDelete,
}: {
  event: EventRecord;
  venues: Venues;
  artists: Artists;
  onUpdate: (id: string, input: UpdateEventInput) => Promise<boolean>;
  onDelete: (id: string) => Promise<boolean>;
}) {
  const startField = useChicagoStart(event.startsAt);
  const artistField = useArtistSlugs();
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
      <EditRecordForm
        recordLabel={event.title}
        onSubmit={(form) => {
          const startsAt = startField.readUtc(form);
          const artistSlugs = artistField.readSlugs(form);
          if (startsAt === null || artistSlugs === null) return;
          return onUpdate(event.id, {
            title: formValue(form, "title"),
            startsAt,
            venueSlug: formValue(form, "venueSlug"),
            artistSlugs,
            styles: csv(formValue(form, "styles")),
            source: provenanceFromForm(form),
          });
        }}
      >
        <FormGrid>
          <Field label="Event title" name="title" defaultValue={event.title} />
          <Field {...startField.fieldProps} />
          <SelectField
            label="Venue"
            name="venueSlug"
            options={venueOptions(venues)}
            defaultValue={event.venue.slug}
          />
          <ArtistPicker
            artists={artists}
            defaultSlugs={event.artists.map((artist) => artist.slug)}
            {...artistField.pickerProps}
          />
          <Field
            label="Styles"
            name="styles"
            defaultValue={event.styles.join(", ")}
          />
          <ProvenanceFields provenance={event.source} />
        </FormGrid>
      </EditRecordForm>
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
      type: "datetime-local" as const,
      defaultValue: original ? chicagoInputValue(original) : undefined,
      error,
      inputRef,
      onInput: () => setError(null),
    },
  };
}
