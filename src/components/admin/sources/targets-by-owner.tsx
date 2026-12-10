"use client";

import { Button } from "@/components/ui/button";

import { DeleteConfirm, FormGrid } from "../form-primitives";
import { EditRecordForm } from "../record-form";
import { keepFocusAfterFailure } from "../review/action-focus";
import {
  cadenceLabel,
  formatSourceTargetUrl,
  healthStatusLabel,
  ownerKindLabel,
  parserStrategyLabel,
  trustLevelLabel,
} from "./format";
import {
  EditSourceTargetFields,
  updateSourceTargetFromForm,
} from "./source-target-fields";
import type {
  SourceOwnerRecord,
  SourceTargetHealthSummary,
  SourceTargetRecord,
  SourceTargetToggleAction,
  UpdateSourceTargetInput,
} from "./types";

function targetToggleLabel(
  action: SourceTargetToggleAction | undefined,
  enabled: boolean,
) {
  if (action === "disable") return "Disabling…";
  if (action === "enable") return "Enabling…";
  return enabled ? "Disable" : "Enable";
}

function SourceTargetRow({
  target,
  health,
  toggleAction,
  allowDevParser,
  onToggleEnabled,
  onUpdateTarget,
  onDeleteTarget,
}: {
  target: SourceTargetRecord;
  health: SourceTargetHealthSummary | undefined;
  toggleAction: SourceTargetToggleAction | undefined;
  allowDevParser: boolean;
  onToggleEnabled: (target: SourceTargetRecord) => Promise<boolean> | void;
  onUpdateTarget: (id: string, input: UpdateSourceTargetInput) => Promise<boolean>;
  onDeleteTarget: (id: string) => Promise<boolean>;
}) {
  const formattedUrl = formatSourceTargetUrl(target.url);
  const failing =
    target.healthStatus === "failing" || health?.status === "failing";
  const togglePending = toggleAction !== undefined;
  const toggleLabel = targetToggleLabel(toggleAction, target.enabled);

  const specRows = [
    { label: "Parser", value: parserStrategyLabel(target.parserStrategy), numeric: false },
    { label: "Trust", value: trustLevelLabel(target.trustLevel), numeric: false },
    { label: "Cadence", value: cadenceLabel(target.refreshCadence), numeric: false },
    { label: "Health", value: healthStatusLabel(target.healthStatus), numeric: false },
    { label: "State", value: target.enabled ? "Enabled" : "Disabled", numeric: false },
    { label: "Failures", value: String(target.failureCount), numeric: true },
    { label: "Rejections", value: String(target.rejectionCount), numeric: true },
    { label: "Duplicates", value: String(target.duplicateCount), numeric: true },
  ];

  return (
    <li
      aria-label={`${target.url} source target`}
      className={
        failing
          ? "border-t border-rule border-l-2 border-l-ink py-4 pl-3"
          : "border-t border-rule py-4"
      }
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0 flex-1">
          {formattedUrl ? (
            <a
              href={target.url.trim()}
              title={target.url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-9 min-w-9 max-w-full items-center font-sans text-body text-signal underline decoration-rule-strong underline-offset-4 transition-colors duration-150 pointer-coarse:min-h-11 pointer-coarse:min-w-11 hover:text-ink"
            >
              <span className="min-w-0 break-words [overflow-wrap:anywhere]">
                {formattedUrl}
              </span>
            </a>
          ) : (
            <p className="break-words [overflow-wrap:anywhere] font-sans text-body text-ink">
              {target.url}
            </p>
          )}
        </div>
        <div className="flex shrink-0 flex-wrap items-start gap-2">
          <Button
            aria-label={`${toggleLabel} ${target.url}`}
            disabled={togglePending}
            onClick={async (event) => {
              const button = event.currentTarget;
              await onToggleEnabled(target);
              keepFocusAfterFailure(button);
            }}
          >
            {toggleLabel}
          </Button>
          <DeleteConfirm
            recordLabel={target.url}
            onDelete={() => onDeleteTarget(target.id)}
          />
        </div>
      </div>

      <dl className="mt-3 grid grid-cols-2 gap-x-6 gap-y-3 sm:grid-cols-4">
        {specRows.map((spec) => {
          const termId = `${target.id}-spec-${spec.label.toLowerCase()}`;
          return (
            <div key={spec.label} className="min-w-0">
              <dt
                id={termId}
                className="font-mono text-label uppercase tracking-[0.14em] text-ink-faint"
              >
                {spec.label}
              </dt>
              <dd
                aria-labelledby={termId}
                className={`mt-1 break-words text-meta ${
                  spec.numeric
                    ? "font-mono tabular-nums text-ink"
                    : spec.label === "State" && !target.enabled
                      ? "font-sans text-ink-dim"
                      : "font-sans text-ink"
                }`}
              >
                {spec.value}
              </dd>
            </div>
          );
        })}
      </dl>

      {health?.warning ? (
        <div className="mt-3 border border-rule-strong border-l-2 border-l-ink bg-panel px-3 py-2">
          <p className="font-mono text-label uppercase tracking-[0.16em] text-ink">
            Health warning
          </p>
          <p className="mt-1 font-sans text-meta text-ink">
            {health.warning}
          </p>
        </div>
      ) : null}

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
  );
}

export function TargetsByOwner({
  owners,
  targets,
  healthByTarget,
  targetToggleActions,
  allowDevParser,
  onToggleEnabled,
  onUpdateTarget,
  onDeleteOwner,
  onDeleteTarget,
}: {
  owners: SourceOwnerRecord[];
  targets: SourceTargetRecord[];
  healthByTarget: Record<string, SourceTargetHealthSummary>;
  targetToggleActions: Record<string, SourceTargetToggleAction>;
  allowDevParser: boolean;
  onToggleEnabled: (target: SourceTargetRecord) => Promise<boolean> | void;
  onUpdateTarget: (id: string, input: UpdateSourceTargetInput) => Promise<boolean>;
  onDeleteOwner: (id: string) => Promise<boolean>;
  onDeleteTarget: (id: string) => Promise<boolean>;
}) {
  if (owners.length === 0) {
    return (
      <p className="text-body text-ink-dim">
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
                <p className="font-mono text-label uppercase tracking-[0.14em] text-ink-faint">
                  {ownerKindLabel(owner.kind)} / {ownerTargets.length} target
                  {ownerTargets.length === 1 ? "" : "s"}
                </p>
              </div>
              <DeleteConfirm
                recordLabel={`${owner.name} source owner`}
                onDelete={() => onDeleteOwner(owner.id)}
              />
            </div>

            {ownerTargets.length === 0 ? (
              <p className="mt-3 border-t border-rule pt-4 text-meta text-ink-dim">
                No source targets for this owner yet.
              </p>
            ) : (
              <ol className="mt-3">
                {ownerTargets.map((target) => (
                  <SourceTargetRow
                    key={target.id}
                    target={target}
                    health={healthByTarget[target.id]}
                    toggleAction={targetToggleActions[target.id]}
                    allowDevParser={allowDevParser}
                    onToggleEnabled={onToggleEnabled}
                    onUpdateTarget={onUpdateTarget}
                    onDeleteTarget={onDeleteTarget}
                  />
                ))}
              </ol>
            )}
          </section>
        );
      })}
    </>
  );
}
