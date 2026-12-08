"use client";

import { Button } from "@/components/ui/button";

import {
  DeleteConfirm,
  Field,
  FormGrid,
  formNumber,
  formValue,
  handleFormSubmit,
  SelectField,
  SubmitButton,
} from "../form-primitives";
import {
  healthStatuses,
  sourceTypes,
  trustLevels,
  type ParserStrategy,
  type SourceOwnerRecord,
  type SourceTargetHealthSummary,
  type SourceTargetRecord,
  type UpdateSourceTargetInput,
} from "./types";

export function TargetsByOwner({
  owners,
  targets,
  healthByTarget,
  parserStrategies,
  onToggleEnabled,
  onUpdateTarget,
  onDeleteOwner,
  onDeleteTarget,
}: {
  owners: SourceOwnerRecord[];
  targets: SourceTargetRecord[];
  healthByTarget: Record<string, SourceTargetHealthSummary>;
  parserStrategies: readonly ParserStrategy[];
  onToggleEnabled: (target: SourceTargetRecord) => void;
  onUpdateTarget: (id: string, input: UpdateSourceTargetInput) => void;
  onDeleteOwner: (id: string) => Promise<boolean>;
  onDeleteTarget: (id: string) => Promise<boolean>;
}) {
  if (owners.length === 0) {
    return (
      <p className="text-sm text-ink-dim">
        No source owners yet. Create an owner to group its targets.
      </p>
    );
  }

  return (
    <>
      {owners.map((owner) => {
        const ownerTargets = targets.filter(
          (target) => target.ownerId === owner.id,
        );
        const headingId = `source-owner-${owner.id}-heading`;

        return (
          <section
            key={owner.id}
            aria-labelledby={headingId}
            className="border-b border-rule pb-6"
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3
                  id={headingId}
                  tabIndex={-1}
                  className="scroll-mt-24 font-display text-xl uppercase text-ink"
                >
                  {owner.name}{" "}
                  <span className="sr-only">source owner</span>
                </h3>
                <p className="font-mono text-[0.68rem] uppercase tracking-[0.14em] text-ink-faint">
                  {owner.kind} / {ownerTargets.length} target
                  {ownerTargets.length === 1 ? "" : "s"}
                </p>
              </div>
              <DeleteConfirm
                recordLabel={`${owner.name} source owner`}
                onDelete={() => onDeleteOwner(owner.id)}
              />
            </div>

            <ol className="mt-3">
              {ownerTargets.map((target) => (
                <li
                  key={target.id}
                  aria-label={`${target.url} source target`}
                  className="border-t border-rule py-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="truncate font-sans text-sm text-ink">
                        {target.url}
                      </p>
                      <p className="font-mono text-[0.68rem] uppercase tracking-[0.14em] text-ink-faint">
                        {target.parserStrategy} / {target.trustLevel} /{" "}
                        {target.healthStatus} /{" "}
                        {target.enabled ? "enabled" : "disabled"}
                      </p>
                      <p className="mt-1 font-mono text-[0.6rem] uppercase tracking-[0.12em] text-ink-faint">
                        failures {target.failureCount} / rejections{" "}
                        {target.rejectionCount} / duplicates{" "}
                        {target.duplicateCount}
                      </p>
                      {healthByTarget[target.id]?.warning ? (
                        <p
                          role="status"
                          aria-label={`${target.url} health warning`}
                          className="mt-1 border-l-2 border-rule-strong pl-2 font-mono text-[0.6rem] uppercase tracking-[0.12em] text-ink"
                        >
                          Warning / {healthByTarget[target.id].warning}
                        </p>
                      ) : null}
                    </div>
                    <div className="flex flex-wrap items-start gap-2">
                      <Button onClick={() => onToggleEnabled(target)}>
                        {target.enabled ? "Disable" : "Enable"}
                      </Button>
                      <DeleteConfirm
                        recordLabel={target.url}
                        onDelete={() => onDeleteTarget(target.id)}
                      />
                    </div>
                  </div>
                  <details className="mt-3">
                    <summary className="cursor-pointer font-mono text-[0.68rem] uppercase tracking-[0.14em] text-signal">
                      Edit
                    </summary>
                    <form
                      aria-label={`Edit ${target.url}`}
                      className="mt-3"
                      onSubmit={handleFormSubmit((form) =>
                        onUpdateTarget(target.id, {
                          url: formValue(form, "url"),
                          sourceType: formValue(form, "sourceType"),
                          parserStrategy: formValue(form, "parserStrategy"),
                          trustLevel: formValue(form, "trustLevel"),
                          healthStatus: formValue(form, "healthStatus"),
                          confidenceAdjustment:
                            formNumber(form, "confidenceAdjustment") ?? 0,
                          refreshCadence: formValue(form, "refreshCadence"),
                          notes: formValue(form, "notes"),
                        }),
                      )}
                    >
                      <FormGrid>
                        <Field
                          label="Target URL"
                          name="url"
                          defaultValue={target.url}
                        />
                        <SelectField
                          label="Source type"
                          name="sourceType"
                          options={sourceTypes}
                          defaultValue={target.sourceType}
                        />
                        <SelectField
                          label="Parser strategy"
                          name="parserStrategy"
                          options={
                            parserStrategies.includes(target.parserStrategy)
                              ? parserStrategies
                              : [...parserStrategies, target.parserStrategy]
                          }
                          defaultValue={target.parserStrategy}
                        />
                        <SelectField
                          label="Trust level"
                          name="trustLevel"
                          options={trustLevels}
                          defaultValue={target.trustLevel}
                        />
                        <SelectField
                          label="Health status"
                          name="healthStatus"
                          options={healthStatuses}
                          defaultValue={target.healthStatus}
                        />
                        <Field
                          label="Refresh cadence"
                          name="refreshCadence"
                          defaultValue={target.refreshCadence}
                          required={false}
                        />
                        <Field
                          label="Confidence adjustment"
                          name="confidenceAdjustment"
                          type="number"
                          defaultValue={target.confidenceAdjustment}
                          required={false}
                        />
                        <Field
                          label="Notes"
                          name="notes"
                          defaultValue={target.notes}
                          required={false}
                        />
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
      })}
    </>
  );
}
