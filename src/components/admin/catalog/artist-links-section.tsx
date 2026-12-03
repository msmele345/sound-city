"use client";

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
        <label className="block font-mono text-[0.68rem] uppercase tracking-[0.16em] text-ink-faint">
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
  onUpdate,
  onDelete,
}: {
  artistLinks: ArtistLinkRecord[];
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
                <p className="font-mono text-[0.68rem] uppercase tracking-[0.14em] text-ink-faint">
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
            <details className="mt-3">
              <summary className="cursor-pointer font-mono text-[0.68rem] uppercase tracking-[0.14em] text-signal">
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
                  <label className="block font-mono text-[0.68rem] uppercase tracking-[0.16em] text-ink-faint">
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
