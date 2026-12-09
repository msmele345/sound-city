"use client";

import { CreateRecordForm } from "../record-form";
import { Field, FormGrid, formValue, SelectField } from "../form-primitives";
import { cityId, ownerKindOptions, type CreateSourceOwnerInput } from "./types";

export function CreateSourceOwnerForm({
  onCreate,
}: {
  onCreate: (input: CreateSourceOwnerInput) => Promise<boolean>;
}) {
  return (
    <CreateRecordForm
      openLabel="New source owner"
      formLabel="Create source owner"
      onSubmit={(form) =>
        onCreate({
          cityId,
          name: formValue(form, "name"),
          slug: formValue(form, "slug"),
          kind: formValue(form, "kind"),
          notes: formValue(form, "notes"),
        })
      }
    >
      <FormGrid>
        <Field label="Owner name" name="name" />
        <Field label="Owner slug" name="slug" required={false} />
        <SelectField label="Kind" name="kind" options={ownerKindOptions} />
        <Field label="Notes" name="notes" required={false} />
      </FormGrid>
    </CreateRecordForm>
  );
}
