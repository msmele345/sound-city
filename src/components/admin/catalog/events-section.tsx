"use client";

import {
  confirmDelete,
  DeleteButton,
  Field,
  FormGrid,
  formValue,
  handleFormSubmit,
  SubmitButton,
} from "../form-primitives";
import {
  csv,
  isoInputValue,
  ProvenanceFields,
  provenanceFromForm,
} from "./form-primitives";
import type { CreateEventInput, EventRecord, UpdateEventInput } from "./types";

export function CreateEventForm({
  onCreate,
}: {
  onCreate: (input: CreateEventInput) => Promise<boolean>;
}) {
  return (
    <form
      aria-label="Create event"
      className="border-b border-rule pb-6"
      onSubmit={handleFormSubmit((form) =>
        onCreate({
          citySlug: "chicago",
          title: formValue(form, "title"),
          slug: formValue(form, "slug"),
          startsAt: formValue(form, "startsAt"),
          venueSlug: formValue(form, "venueSlug"),
          artistSlugs: csv(formValue(form, "artistSlugs")),
          styles: csv(formValue(form, "styles")),
          source: provenanceFromForm(form),
        }),
      )}
    >
      <h3 className="font-display text-2xl uppercase leading-none text-ink">
        Event
      </h3>
      <FormGrid>
        <Field label="Event title" name="title" />
        <Field label="Event slug" name="slug" />
        <Field label="Starts at" name="startsAt" type="datetime-local" />
        <Field label="Venue slug" name="venueSlug" />
        <Field label="Artist slugs" name="artistSlugs" />
        <Field label="Styles" name="styles" />
        <ProvenanceFields />
      </FormGrid>
      <div className="mt-4">
        <SubmitButton>Create</SubmitButton>
      </div>
    </form>
  );
}

export function EventsList({
  events,
  onUpdate,
  onDelete,
}: {
  events: EventRecord[];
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
      <ol className="mt-2">
        {events.map((event) => (
          <li
            key={event.id}
            aria-label={`${event.title} event record`}
            className="border-b border-rule py-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="font-display text-xl uppercase text-ink">
                  {event.title}
                </h3>
                <p className="font-mono text-[0.68rem] uppercase tracking-[0.14em] text-ink-faint">
                  {event.venue.name} /{" "}
                  {event.artists.map((artist) => artist.name).join(", ")}
                </p>
              </div>
              <DeleteButton
                onClick={() => {
                  if (confirmDelete(event.title)) {
                    void onDelete(event.id);
                  }
                }}
              />
            </div>
            <details className="mt-3">
              <summary className="cursor-pointer font-mono text-[0.68rem] uppercase tracking-[0.14em] text-signal">
                Edit
              </summary>
              <form
                aria-label={`Edit ${event.title}`}
                className="mt-3"
                onSubmit={handleFormSubmit((form) =>
                  onUpdate(event.id, {
                    title: formValue(form, "title"),
                    startsAt: formValue(form, "startsAt"),
                    venueSlug: formValue(form, "venueSlug"),
                    artistSlugs: csv(formValue(form, "artistSlugs")),
                    styles: csv(formValue(form, "styles")),
                    source: provenanceFromForm(form),
                  }),
                )}
              >
                <FormGrid>
                  <Field
                    label="Event title"
                    name="title"
                    defaultValue={event.title}
                  />
                  <Field
                    label="Starts at"
                    name="startsAt"
                    type="datetime-local"
                    defaultValue={isoInputValue(event.startsAt)}
                  />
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
                  <SubmitButton>Save changes</SubmitButton>
                </div>
              </form>
            </details>
          </li>
        ))}
      </ol>
    </section>
  );
}
