"use client";

import { useMemo, useRef, useState } from "react";

import { CreateRecordForm, EditRecordForm } from "../record-form";
import {
  DeleteConfirm,
  Field,
  FormGrid,
  formValue,
  SelectField,
} from "../form-primitives";
import { formatChicagoDateTime } from "@/components/ui/format";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { SourceTrustLine } from "@/components/ui/source-trust-line";
import {
  chicagoInputValue,
  chicagoStartToUtc,
  parseStartsAt,
} from "@/lib/chicago-time";
import { isPastPublicStart } from "@/lib/public-events";

import { useQueryChoice } from "../use-query-choice";

import { ArtistPicker, useArtistSlugs } from "./artist-picker";
import {
  choiceOptions,
  ProvenanceFields,
  provenanceFromForm,
} from "./form-primitives";
import { StylePicker, stylesFromForm } from "./style-picker";
import type {
  CatalogChoice,
  CreateEventInput,
  EventRecord,
  UpdateEventInput,
} from "./types";

function missingRecords(venues: readonly CatalogChoice[], artists: readonly CatalogChoice[]) {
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
  venues: readonly CatalogChoice[];
  artists: readonly CatalogChoice[];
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
          styles: stylesFromForm(form),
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
          options={choiceOptions(venues)}
          placeholder="Choose a venue"
        />
        <ArtistPicker artists={artists} {...artistField.pickerProps} />
        <StylePicker />
        <ProvenanceFields />
      </FormGrid>
    </CreateRecordForm>
  );
}

const eventTimeframes = [
  { value: "upcoming", label: "Upcoming" },
  { value: "past", label: "Past" },
  { value: "all", label: "All" },
] as const;

type EventTimeframe = (typeof eventTimeframes)[number]["value"];

const emptyTimeframeCopy: Record<EventTimeframe, string> = {
  upcoming: "No upcoming events.",
  past: "No past events.",
  all: "No events yet.",
};

function startTime(event: EventRecord) {
  return parseStartsAt(event.startsAt)?.getTime() ?? Number.POSITIVE_INFINITY;
}

/**
 * Past uses the public feed's cutoff, so an event leaves Upcoming here when it
 * leaves the public dashboard. An event without a readable start stays in
 * Upcoming, where it still needs attention.
 */
function eventsByTimeframe(events: readonly EventRecord[], now: Date) {
  const byStart = [...events].sort((a, b) => startTime(a) - startTime(b));
  const upcoming: EventRecord[] = [];
  const past: EventRecord[] = [];
  for (const event of byStart) {
    const isPast = isPastPublicStart(event.startsAt, now, "America/Chicago");
    (isPast ? past : upcoming).push(event);
  }
  // Most recent first: the shows a maintainer is most likely to clean up.
  return { upcoming, past: past.reverse(), all: byStart };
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
  venues: readonly CatalogChoice[];
  artists: readonly CatalogChoice[];
  loaded: boolean;
  onUpdate: (id: string, input: UpdateEventInput) => Promise<boolean>;
  onDelete: (id: string) => Promise<boolean>;
}) {
  const [timeframe, setTimeframe] = useQueryChoice(
    "events",
    eventTimeframes,
    "upcoming",
  );
  const grouped = useMemo(() => eventsByTimeframe(events, new Date()), [events]);
  const shown = grouped[timeframe];

  return (
    <section aria-labelledby="events-heading">
      <h2
        id="events-heading"
        tabIndex={-1}
        className="scroll-mt-24 font-display text-2xl uppercase leading-none text-ink"
      >
        Events
      </h2>
      <div className="mt-3">
        <SegmentedControl
          label="Show events"
          name="event-timeframe"
          value={timeframe}
          options={eventTimeframes.map((option) => ({
            value: option.value,
            label: loaded
              ? `${option.label} (${grouped[option.value].length})`
              : option.label,
          }))}
          onChange={setTimeframe}
        />
      </div>
      {loaded && shown.length === 0 ? (
        <p className="mt-2 text-body text-ink-dim">
          {events.length === 0 ? "No events yet." : emptyTimeframeCopy[timeframe]}
        </p>
      ) : null}
      <ol className="mt-2">
        {shown.map((event) => (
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
  venues: readonly CatalogChoice[];
  artists: readonly CatalogChoice[];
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
        <DeleteConfirm
          recordLabel={event.title}
          onDelete={() => onDelete(event.id)}
        />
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
            styles: stylesFromForm(form),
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
            options={choiceOptions(venues)}
            defaultValue={event.venue.slug}
          />
          <ArtistPicker
            artists={artists}
            defaultSlugs={event.artists.map((artist) => artist.slug)}
            {...artistField.pickerProps}
          />
          <StylePicker defaultStyles={event.styles} />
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
