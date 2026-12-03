"use client";

import type { VenueSignalCategory } from "@/components/ui/types";

import {
  confirmDelete,
  DeleteButton,
  Field,
  FormGrid,
  formValue,
  handleFormSubmit,
  SubmitButton,
  TextAreaField,
} from "../form-primitives";
import { ProvenanceFields, provenanceFromForm } from "./form-primitives";
import {
  venueSignalCategories,
  type CreateVenueSignalInput,
  type UpdateVenueSignalInput,
  type VenueSignalRecord,
} from "./types";

export function CreateVenueSignalForm({
  defaultVenueSlug,
  onCreate,
}: {
  defaultVenueSlug?: string;
  onCreate: (input: CreateVenueSignalInput) => Promise<boolean>;
}) {
  return (
    <form
      aria-label="Create venue signal"
      className="border-b border-rule pb-6"
      onSubmit={handleFormSubmit((form) =>
        onCreate({
          venueSlug: formValue(form, "venueSlug"),
          category: formValue(form, "category") as VenueSignalCategory,
          value: formValue(form, "value"),
          source: provenanceFromForm(form),
        }),
      )}
    >
      <h3 className="font-display text-2xl uppercase leading-none text-ink">
        Venue Signal
      </h3>
      <FormGrid>
        <Field
          label="Venue slug"
          name="venueSlug"
          defaultValue={defaultVenueSlug}
        />
        <label className="block font-mono text-[0.68rem] uppercase tracking-[0.16em] text-ink-faint">
          Category
          <select
            name="category"
            className="mt-2 w-full border border-rule bg-bg px-3 py-2 text-sm text-ink"
          >
            {venueSignalCategories.map((category) => (
              <option key={category} value={category}>
                {category}
              </option>
            ))}
          </select>
        </label>
        <TextAreaField label="Value" name="value" />
        <ProvenanceFields />
      </FormGrid>
      <div className="mt-4">
        <SubmitButton>Create</SubmitButton>
      </div>
    </form>
  );
}

export function VenueSignalsList({
  venueSignals,
  onUpdate,
  onDelete,
}: {
  venueSignals: VenueSignalRecord[];
  onUpdate: (id: string, input: UpdateVenueSignalInput) => Promise<boolean>;
  onDelete: (id: string) => Promise<boolean>;
}) {
  return (
    <section aria-labelledby="signals-heading">
      <h2
        id="signals-heading"
        className="font-display text-2xl uppercase leading-none text-ink"
      >
        Venue Signals
      </h2>
      <ol className="mt-2">
        {venueSignals.map((signal) => (
          <li
            key={signal.id}
            aria-label={`${signal.category} venue signal record`}
            className="border-b border-rule py-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="font-display text-xl uppercase text-ink">
                  {signal.category}
                </h3>
                <p className="text-sm text-ink-dim">{signal.value}</p>
              </div>
              <DeleteButton
                onClick={() => {
                  if (confirmDelete(`${signal.category} signal`)) {
                    void onDelete(signal.id);
                  }
                }}
              />
            </div>
            <details className="mt-3">
              <summary className="cursor-pointer font-mono text-[0.68rem] uppercase tracking-[0.14em] text-signal">
                Edit
              </summary>
              <form
                aria-label={`Edit ${signal.category} signal`}
                className="mt-3"
                onSubmit={handleFormSubmit((form) =>
                  onUpdate(signal.id, {
                    category: formValue(form, "category") as VenueSignalCategory,
                    value: formValue(form, "value"),
                    source: provenanceFromForm(form),
                  }),
                )}
              >
                <FormGrid>
                  <label className="block font-mono text-[0.68rem] uppercase tracking-[0.16em] text-ink-faint">
                    Category
                    <select
                      name="category"
                      defaultValue={signal.category}
                      className="mt-2 w-full border border-rule bg-bg px-3 py-2 text-sm text-ink"
                    >
                      {venueSignalCategories.map((category) => (
                        <option key={category} value={category}>
                          {category}
                        </option>
                      ))}
                    </select>
                  </label>
                  <TextAreaField
                    label="Value"
                    name="value"
                    defaultValue={signal.value}
                  />
                  <ProvenanceFields provenance={signal.source} />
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
