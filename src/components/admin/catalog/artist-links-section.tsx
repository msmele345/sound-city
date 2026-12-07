"use client";

import { SourceTrustLine } from "@/components/ui/source-trust-line";

import { CreateRecordForm, EditRecordForm } from "../record-form";
import {
  confirmDelete,
  DeleteButton,
  Field,
  FormGrid,
  formValue,
  ReadOnlyField,
  SelectField,
} from "../form-primitives";
import { ProvenanceFields, provenanceFromForm } from "./form-primitives";
import {
  artistLinkKinds,
  type ArtistLinkKind,
  type ArtistRecord,
  type ArtistLinkRecord,
  type CreateArtistLinkInput,
  type UpdateArtistLinkInput,
} from "./types";

type Artists = readonly Pick<ArtistRecord, "name" | "slug">[];

export function CreateArtistLinkForm({
  artists,
  onCreate,
}: {
  artists: Artists;
  onCreate: (input: CreateArtistLinkInput) => Promise<boolean>;
}) {
  return (
    <CreateRecordForm
      openLabel="New artist link"
      formLabel="Create artist link"
      unavailable={
        artists.length === 0
          ? "Create an artist before adding an artist link."
          : undefined
      }
      onSubmit={(form) =>
        onCreate({
          artistSlug: formValue(form, "artistSlug"),
          kind: formValue(form, "kind") as ArtistLinkKind,
          label: formValue(form, "label"),
          url: formValue(form, "url"),
          source: provenanceFromForm(form),
        })
      }
    >
      <FormGrid>
        <SelectField
          label="Artist"
          name="artistSlug"
          options={artists.map((artist) => ({
            value: artist.slug,
            label: artist.name,
          }))}
          placeholder="Choose an artist"
        />
        <SelectField label="Kind" name="kind" options={artistLinkKinds} />
        <Field label="Label" name="label" />
        <Field label="Link URL" name="url" />
        <ProvenanceFields />
      </FormGrid>
    </CreateRecordForm>
  );
}

export function ArtistLinksList({
  artistLinks,
  artists,
  loaded,
  onUpdate,
  onDelete,
}: {
  artistLinks: ArtistLinkRecord[];
  artists: Artists;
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
            <EditRecordForm
              recordLabel={link.label}
              onSubmit={(form) =>
                onUpdate(link.id, {
                  kind: formValue(form, "kind") as ArtistLinkKind,
                  label: formValue(form, "label"),
                  url: formValue(form, "url"),
                  source: provenanceFromForm(form),
                })
              }
            >
              <FormGrid>
                <ReadOnlyField
                  label="Artist"
                  value={
                    artists.find((artist) => artist.slug === link.artistSlug)
                      ?.name ?? link.artistSlug
                  }
                />
                <SelectField
                  label="Kind"
                  name="kind"
                  options={artistLinkKinds}
                  defaultValue={link.kind}
                />
                <Field label="Label" name="label" defaultValue={link.label} />
                <Field label="Link URL" name="url" defaultValue={link.url} />
                <ProvenanceFields provenance={link.source} />
              </FormGrid>
            </EditRecordForm>
          </li>
        ))}
      </ol>
    </section>
  );
}
