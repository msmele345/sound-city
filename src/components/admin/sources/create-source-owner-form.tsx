"use client";

import {
  Field,
  FormGrid,
  formValue,
  handleFormSubmit,
  SelectField,
  SubmitButton,
} from "../form-primitives";
import { cityId, ownerKinds, type CreateSourceOwnerInput } from "./types";

export function CreateSourceOwnerForm({
  onCreate,
}: {
  onCreate: (input: CreateSourceOwnerInput) => Promise<unknown> | void;
}) {
  return (
    <form
      aria-label="Create source owner"
      className="border-b border-rule pb-6"
      onSubmit={handleFormSubmit((form) =>
        onCreate({
          cityId,
          name: formValue(form, "name"),
          slug: formValue(form, "slug"),
          kind: formValue(form, "kind"),
          notes: formValue(form, "notes"),
        }),
      )}
    >
      <h3 className="font-display text-2xl uppercase leading-none text-ink">
        Source Owner
      </h3>
      <FormGrid>
        <Field label="Owner name" name="name" />
        <Field label="Owner slug" name="slug" required={false} />
        <SelectField label="Kind" name="kind" options={ownerKinds} />
        <Field label="Notes" name="notes" required={false} />
      </FormGrid>
      <div className="mt-4">
        <SubmitButton>Create owner</SubmitButton>
      </div>
    </form>
  );
}
