"use client";

import {
  Field,
  FormGrid,
  formNumber,
  formValue,
  handleFormSubmit,
  SelectField,
  SubmitButton,
} from "../form-primitives";
import {
  cityId,
  sourceTypes,
  trustLevels,
  type CreateSourceTargetInput,
  type ParserStrategy,
  type SourceOwnerRecord,
} from "./types";

export function CreateSourceTargetForm({
  owners,
  parserStrategies,
  onCreate,
}: {
  owners: SourceOwnerRecord[];
  parserStrategies: readonly ParserStrategy[];
  onCreate: (input: CreateSourceTargetInput) => Promise<unknown> | void;
}) {
  return (
    <div className="border-b border-rule pb-6">
      <h3 className="font-display text-2xl uppercase leading-none text-ink">
        Source Target
      </h3>
      {owners.length === 0 ? (
        <p className="mt-3 text-sm text-ink-dim">
          Create a source owner first — every target is grouped under an owner.
        </p>
      ) : (
        <form
          aria-label="Create source target"
          className="mt-3"
          onSubmit={handleFormSubmit((form) =>
            onCreate({
              cityId,
              ownerId: formValue(form, "ownerId"),
              url: formValue(form, "url"),
              sourceType: formValue(form, "sourceType"),
              parserStrategy: formValue(form, "parserStrategy"),
              trustLevel: formValue(form, "trustLevel"),
              enabled: form.get("enabled") === "on",
              confidenceAdjustment:
                formNumber(form, "confidenceAdjustment") ?? 0,
              healthStatus: "healthy",
              refreshCadence: formValue(form, "refreshCadence"),
              notes: formValue(form, "notes"),
            }),
          )}
        >
          <FormGrid>
            <label className="block font-mono text-[0.68rem] uppercase tracking-[0.16em] text-ink-faint">
              Owner
              <select
                name="ownerId"
                defaultValue={owners[0]?.id}
                className="mt-2 w-full border border-rule bg-bg px-3 py-2 text-sm text-ink"
              >
                {owners.map((owner) => (
                  <option key={owner.id} value={owner.id}>
                    {owner.name}
                  </option>
                ))}
              </select>
            </label>
            <Field label="Target URL" name="url" />
            <SelectField
              label="Source type"
              name="sourceType"
              options={sourceTypes}
            />
            <SelectField
              label="Parser strategy"
              name="parserStrategy"
              options={parserStrategies}
            />
            <SelectField
              label="Trust level"
              name="trustLevel"
              options={trustLevels}
            />
            <Field
              label="Refresh cadence"
              name="refreshCadence"
              defaultValue="daily"
              required={false}
            />
            <Field
              label="Confidence adjustment"
              name="confidenceAdjustment"
              type="number"
              defaultValue={0}
              required={false}
            />
            <Field label="Notes" name="notes" required={false} />
            <label className="flex items-center gap-2 font-mono text-[0.68rem] uppercase tracking-[0.16em] text-ink-faint">
              <input
                name="enabled"
                type="checkbox"
                defaultChecked
                className="accent-signal"
              />
              Enabled
            </label>
          </FormGrid>
          <div className="mt-4">
            <SubmitButton>Create target</SubmitButton>
          </div>
        </form>
      )}
    </div>
  );
}
