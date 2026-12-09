"use client";

import { Button } from "@/components/ui/button";

import { DeleteConfirm, FormGrid } from "../form-primitives";
import { EditRecordForm } from "../record-form";
import {
  EditSourceTargetFields,
  updateSourceTargetFromForm,
} from "./source-target-fields";
import type {
  SourceOwnerRecord,
  SourceTargetHealthSummary,
  SourceTargetRecord,
  UpdateSourceTargetInput,
} from "./types";

export function TargetsByOwner({
  owners,
  targets,
  healthByTarget,
  allowDevParser,
  onToggleEnabled,
  onUpdateTarget,
  onDeleteOwner,
  onDeleteTarget,
}: {
  owners: SourceOwnerRecord[];
  targets: SourceTargetRecord[];
  healthByTarget: Record<string, SourceTargetHealthSummary>;
  allowDevParser: boolean;
  onToggleEnabled: (target: SourceTargetRecord) => void;
  onUpdateTarget: (id: string, input: UpdateSourceTargetInput) => Promise<boolean>;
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
                  <EditRecordForm
                    recordLabel={target.url}
                    onSubmit={(form) =>
                      onUpdateTarget(target.id, updateSourceTargetFromForm(form))
                    }
                  >
                    <FormGrid>
                      <EditSourceTargetFields
                        target={target}
                        allowDevParser={allowDevParser}
                      />
                    </FormGrid>
                  </EditRecordForm>
                </li>
              ))}
            </ol>
          </section>
        );
      })}
    </>
  );
}
