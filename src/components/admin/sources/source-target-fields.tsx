"use client";

import {
  Field,
  formNumber,
  formValue,
  SegmentedField,
  SelectField,
} from "../form-primitives";
import {
  healthStatusOptions,
  offeredParserStrategies,
  parserStrategyOptions,
  refreshCadenceOptions,
  sourceTypeOptions,
  trustLevelOptions,
  withCurrentOption,
  type SourceTargetRecord,
  type UpdateSourceTargetInput,
} from "./types";

/** The fields create and edit share. A target fills them with its values. */
export function SourceTargetFields({
  target,
  allowDevParser,
}: {
  target?: SourceTargetRecord;
  allowDevParser: boolean;
}) {
  return (
    <>
      <Field label="Target URL" name="url" defaultValue={target?.url} />
      <SelectField
        label="Source type"
        name="sourceType"
        options={sourceTypeOptions}
        defaultValue={target?.sourceType}
      />
      <SelectField
        label="Parser strategy"
        name="parserStrategy"
        options={withCurrentOption(
          offeredParserStrategies(allowDevParser),
          target?.parserStrategy,
          parserStrategyOptions,
        )}
        defaultValue={target?.parserStrategy}
      />
      <SegmentedField
        label="Trust level"
        name="trustLevel"
        options={trustLevelOptions}
        defaultValue={target?.trustLevel ?? trustLevelOptions[0].value}
      />
      <SegmentedField
        label="Refresh cadence"
        name="refreshCadence"
        options={withCurrentOption(refreshCadenceOptions, target?.refreshCadence)}
        defaultValue={target?.refreshCadence ?? "daily"}
      />
      <Field
        label="Confidence adjustment"
        name="confidenceAdjustment"
        type="number"
        defaultValue={target?.confidenceAdjustment ?? 0}
        required={false}
      />
      <Field
        label="Notes"
        name="notes"
        defaultValue={target?.notes}
        required={false}
      />
    </>
  );
}

/** Reads the fields `SourceTargetFields` renders. */
export function sourceTargetFromForm(form: FormData) {
  return {
    url: formValue(form, "url"),
    sourceType: formValue(form, "sourceType"),
    parserStrategy: formValue(form, "parserStrategy"),
    trustLevel: formValue(form, "trustLevel"),
    confidenceAdjustment: formNumber(form, "confidenceAdjustment") ?? 0,
    refreshCadence: formValue(form, "refreshCadence"),
    notes: formValue(form, "notes"),
  };
}

/** The edit form: the shared fields plus health status. */
export function EditSourceTargetFields({
  target,
  allowDevParser,
}: {
  target: SourceTargetRecord;
  allowDevParser: boolean;
}) {
  return (
    <>
      <SourceTargetFields target={target} allowDevParser={allowDevParser} />
      <SegmentedField
        label="Health status"
        name="healthStatus"
        options={healthStatusOptions}
        defaultValue={target.healthStatus}
      />
    </>
  );
}

export function updateSourceTargetFromForm(form: FormData): UpdateSourceTargetInput {
  return { ...sourceTargetFromForm(form), healthStatus: formValue(form, "healthStatus") };
}
