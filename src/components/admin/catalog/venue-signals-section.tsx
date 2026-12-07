"use client";

import { SourceTrustLine } from "@/components/ui/source-trust-line";
import type { VenueSignalCategory } from "@/components/ui/types";

import { CreateRecordForm, EditRecordForm } from "../record-form";
import {
  confirmDelete,
  DeleteButton,
  Field,
  FormGrid,
  formValue,
  SelectField,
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
    <CreateRecordForm
      openLabel="New venue signal"
      formLabel="Create venue signal"
      onSubmit={(form) =>
        onCreate({
          venueSlug: formValue(form, "venueSlug"),
          category: formValue(form, "category") as VenueSignalCategory,
          value: formValue(form, "value"),
          source: provenanceFromForm(form),
        })
      }
    >
      <FormGrid>
        <Field
          label="Venue slug"
          name="venueSlug"
          defaultValue={defaultVenueSlug}
        />
        <SelectField label="Category" name="category" options={venueSignalCategories} />
        <TextAreaField label="Value" name="value" />
        <ProvenanceFields />
      </FormGrid>
    </CreateRecordForm>
  );
}

export function VenueSignalsList({
  venueSignals,
  loaded,
  onUpdate,
  onDelete,
}: {
  venueSignals: VenueSignalRecord[];
  loaded: boolean;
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
      {loaded && venueSignals.length === 0 ? (
        <p className="mt-2 text-body text-ink-dim">No venue signals yet.</p>
      ) : null}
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
            <SourceTrustLine source={signal.source} />
            <EditRecordForm
              recordLabel={`${signal.category} signal`}
              onSubmit={(form) =>
                onUpdate(signal.id, {
                  category: formValue(form, "category") as VenueSignalCategory,
                  value: formValue(form, "value"),
                  source: provenanceFromForm(form),
                })
              }
            >
              <FormGrid>
                <SelectField
                  label="Category"
                  name="category"
                  options={venueSignalCategories}
                  defaultValue={signal.category}
                />
                <TextAreaField label="Value" name="value" defaultValue={signal.value} />
                <ProvenanceFields provenance={signal.source} />
              </FormGrid>
            </EditRecordForm>
          </li>
        ))}
      </ol>
    </section>
  );
}
