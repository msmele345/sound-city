"use client";

import { SourceTrustLine } from "@/components/ui/source-trust-line";

import {
  confirmDelete,
  DeleteButton,
  Field,
  FormGrid,
  formNumber,
  formValue,
  handleFormSubmit,
  SubmitButton,
} from "../form-primitives";
import { ProvenanceFields, provenanceFromForm } from "./form-primitives";
import type { CreateVenueInput, UpdateVenueInput, VenueRecord } from "./types";

export function CreateVenueForm({
  onCreate,
}: {
  onCreate: (input: CreateVenueInput) => Promise<boolean>;
}) {
  return (
    <form
      aria-label="Create venue"
      className="border-b border-rule pb-6"
      onSubmit={handleFormSubmit((form) =>
        onCreate({
          citySlug: "chicago",
          name: formValue(form, "name"),
          slug: formValue(form, "slug"),
          neighborhood: formValue(form, "neighborhood"),
          address: formValue(form, "address"),
          capacity: formNumber(form, "capacity"),
          source: provenanceFromForm(form),
        }),
      )}
    >
      <h3 className="font-display text-2xl uppercase leading-none text-ink">
        Venue
      </h3>
      <FormGrid>
        <Field label="Venue name" name="name" />
        <Field label="Venue slug" name="slug" />
        <Field label="Neighborhood" name="neighborhood" />
        <Field label="Address" name="address" />
        <Field label="Capacity" name="capacity" type="number" />
        <ProvenanceFields />
      </FormGrid>
      <div className="mt-4">
        <SubmitButton>Create</SubmitButton>
      </div>
    </form>
  );
}

export function VenuesList({
  venues,
  loaded,
  onUpdate,
  onDelete,
}: {
  venues: VenueRecord[];
  loaded: boolean;
  onUpdate: (id: string, input: UpdateVenueInput) => Promise<boolean>;
  onDelete: (id: string) => Promise<boolean>;
}) {
  return (
    <section aria-labelledby="venues-heading">
      <h2
        id="venues-heading"
        className="font-display text-2xl uppercase leading-none text-ink"
      >
        Venues
      </h2>
      {loaded && venues.length === 0 ? (
        <p className="mt-2 text-body text-ink-dim">No venues yet.</p>
      ) : null}
      <ol className="mt-2">
        {venues.map((venue) => (
          <li
            key={venue.id}
            aria-label={`${venue.name} venue record`}
            className="border-b border-rule py-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="font-display text-xl uppercase text-ink">
                  {venue.name}
                </h3>
                <p className="font-mono text-label uppercase tracking-[0.14em] text-ink-faint">
                  {venue.neighborhood} / {venue.capacity ?? "unknown"} cap
                </p>
              </div>
              <DeleteButton
                onClick={() => {
                  if (confirmDelete(venue.name)) {
                    void onDelete(venue.id);
                  }
                }}
              />
            </div>
            <SourceTrustLine source={venue.source} />
            <details className="mt-3">
              <summary className="pressable flex min-h-9 w-fit cursor-pointer items-center py-2.5 font-mono text-label uppercase tracking-[0.14em] text-signal pointer-coarse:min-h-11 pointer-coarse:py-3.5">
                Edit
              </summary>
              <form
                aria-label={`Edit ${venue.name}`}
                className="mt-3"
                onSubmit={handleFormSubmit((form) =>
                  onUpdate(venue.id, {
                    name: formValue(form, "name"),
                    neighborhood: formValue(form, "neighborhood"),
                    address: formValue(form, "address"),
                    capacity: formNumber(form, "capacity"),
                    source: provenanceFromForm(form),
                  }),
                )}
              >
                <FormGrid>
                  <Field
                    label="Venue name"
                    name="name"
                    defaultValue={venue.name}
                  />
                  <Field
                    label="Neighborhood"
                    name="neighborhood"
                    defaultValue={venue.neighborhood}
                  />
                  <Field
                    label="Address"
                    name="address"
                    defaultValue={venue.address}
                  />
                  <Field
                    label="Capacity"
                    name="capacity"
                    type="number"
                    defaultValue={venue.capacity ?? undefined}
                  />
                  <ProvenanceFields provenance={venue.source} />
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
