"use client";

import { CreateRecordForm } from "../record-form";
import {
  FormGrid,
  formValue,
  SelectField,
  ToggleChipField,
} from "../form-primitives";
import { SourceTargetFields, sourceTargetFromForm } from "./source-target-fields";
import {
  cityId,
  type CreateSourceTargetInput,
  type SourceOwnerRecord,
} from "./types";

export function CreateSourceTargetForm({
  owners,
  loaded = true,
  allowDevParser,
  onCreate,
}: {
  owners: SourceOwnerRecord[];
  loaded?: boolean;
  allowDevParser: boolean;
  onCreate: (input: CreateSourceTargetInput) => Promise<boolean>;
}) {
  return (
    <CreateRecordForm
      openLabel="New source target"
      formLabel="Create source target"
      unavailable={
        !loaded
          ? "Source owners are not loaded yet."
          : owners.length === 0
            ? "Create a source owner first. Every target is grouped under an owner."
            : undefined
      }
      onSubmit={(form) =>
        onCreate({
          cityId,
          ownerId: formValue(form, "ownerId"),
          ...sourceTargetFromForm(form),
          enabled: form.get("enabled") === "on",
          healthStatus: "healthy",
        })
      }
    >
      <FormGrid>
        <SelectField
          label="Owner"
          name="ownerId"
          options={owners.map((owner) => ({ value: owner.id, label: owner.name }))}
          defaultValue={owners[0]?.id}
        />
        <SourceTargetFields allowDevParser={allowDevParser} />
        <ToggleChipField label="Enabled" name="enabled" defaultChecked />
      </FormGrid>
    </CreateRecordForm>
  );
}
