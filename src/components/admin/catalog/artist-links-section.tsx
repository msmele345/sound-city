"use client";

import { SourceTrustLine } from "@/components/ui/source-trust-line";

import {
  confirmDelete,
  DeleteButton,
  Field,
  FormGrid,
  formValue,
  handleFormSubmit,
  SubmitButton,
} from "../form-primitives";
import { ProvenanceFields, provenanceFromForm } from "./form-primitives";
import {
  artistLinkKinds,
  type ArtistLinkKind,
  type ArtistLinkRecord,
  type CreateArtistLinkInput,
  type UpdateArtistLinkInput,
} from "./types";

export function CreateArtistLinkForm({
  defaultArtistSlug,
  onCreate,
}: {
  defaultArtistSlug?: string;
  onCreate: (input: CreateArtistLinkInput) => Promise<boolean>;
}) {
  return (
    <form
      aria-label="Create artist link"
      className="border-b border-rule pb-6"
      onSubmit={handleFormSubmit((form) =>
        onCreate({
          artistSlug: formValue(form, "artistSlug"),
          kind: formValue(form, "kind") as ArtistLinkKind,
          label: formValue(form, "label"),
          url: formValue(form, "url"),
          source: provenanceFromForm(form),
        }),
      )}
    >
      <h3 className="font-display text-2xl uppercase leading-none text-ink">
        Artist Link
      </h3>
      <FormGrid>
        <Field
          label="Artist slug"
          name="artistSlug"
          defaultValue={defaultArtistSlug}
        />
        <label className="block font-mono text-label uppercase tracking-[0.16em] text-ink-faint">
          Kind
          <select
            name="kind"
            className="mt-2 w-full border border-rule bg-bg px-3 py-2 text-sm text-ink"
          >
            {artistLinkKinds.map((kind) => (
              <option key={kind} value={kind}>
                {kind}
              </option>
            ))}
          </select>
        </label>
        <Field label="Label" name="label" />
        <Field label="Link URL" name="url" />
        <ProvenanceFields />
      </FormGrid>
      <div className="mt-4">
        <SubmitButton>Create</SubmitButton>
      </div>
    </form>
  );
}

export function ArtistLinksList({
  artistLinks,
  loaded,
  onUpdate,
  onDelete,
}: {
  artistLinks: ArtistLinkRecord[];
  loaded: boolean;
  onUpdate: (id: string, input: UpdateArtistLinkInput) => Promise<boolean>;
  onDelete: (id: string) => Promise<boolean>;
}) {
  return (
    <section aria-labelledby="links-heading">
      <h2
        id="links-heading"
        className="font-display text-2xl uppercase leading-none text-ink"
      >
        Artist Links
      </h2>
      {loaded && artistLinks.length === 0 ? (
        <p className="mt-2 text-body text-ink-dim">No artist links yet.</p>
      ) : null}
      <ol className="mt-2">
        {artistLinks.map((link) => (
          <li
            key={link.id}
            aria-label={`${link.label} artist link record`}
            className="border-b border-rule py-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="font-display text-xl uppercase text-ink">
                  {link.label}
                </h3>
                <p className="font-mono text-label uppercase tracking-[0.14em] text-ink-faint">
                  {link.artistSlug} / {link.kind}
                </p>
              </div>
              <DeleteButton
                onClick={() => {
                  if (confirmDelete(link.label)) {
                    void onDelete(link.id);
                  }
                }}
              />
            </div>
            <SourceTrustLine source={link.source} />
            <details className="mt-3">
              <summary className="pressable flex min-h-9 w-fit cursor-pointer items-center py-2.5 font-mono text-label uppercase tracking-[0.14em] text-signal pointer-coarse:min-h-11 pointer-coarse:py-3.5">
                Edit
              </summary>
              <form
                aria-label={`Edit ${link.label}`}
                className="mt-3"
                onSubmit={handleFormSubmit((form) =>
                  onUpdate(link.id, {
                    kind: formValue(form, "kind") as ArtistLinkKind,
                    label: formValue(form, "label"),
                    url: formValue(form, "url"),
                    source: provenanceFromForm(form),
                  }),
                )}
              >
                <FormGrid>
                  <label className="block font-mono text-label uppercase tracking-[0.16em] text-ink-faint">
                    Kind
                    <select
                      name="kind"
                      defaultValue={link.kind}
                      className="mt-2 w-full border border-rule bg-bg px-3 py-2 text-sm text-ink"
                    >
                      {artistLinkKinds.map((kind) => (
                        <option key={kind} value={kind}>
                          {kind}
                        </option>
                      ))}
                    </select>
                  </label>
                  <Field
                    label="Label"
                    name="label"
                    defaultValue={link.label}
                  />
                  <Field label="Link URL" name="url" defaultValue={link.url} />
                  <ProvenanceFields provenance={link.source} />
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
