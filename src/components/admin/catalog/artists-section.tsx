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
  TextAreaField,
} from "../form-primitives";
import { csv, ProvenanceFields, provenanceFromForm } from "./form-primitives";
import type {
  ArtistRecord,
  CreateArtistInput,
  UpdateArtistInput,
} from "./types";

export function CreateArtistForm({
  onCreate,
}: {
  onCreate: (input: CreateArtistInput) => Promise<boolean>;
}) {
  return (
    <form
      aria-label="Create artist"
      className="border-b border-rule pb-6"
      onSubmit={handleFormSubmit((form) =>
        onCreate({
          citySlug: "chicago",
          name: formValue(form, "name"),
          slug: formValue(form, "slug"),
          styles: csv(formValue(form, "styles")),
          bio: formValue(form, "bio"),
          showcase: form.get("showcase") === "on",
          source: provenanceFromForm(form),
        }),
      )}
    >
      <h3 className="font-display text-2xl uppercase leading-none text-ink">
        Artist
      </h3>
      <FormGrid>
        <Field label="Artist name" name="name" />
        <Field label="Artist slug" name="slug" />
        <Field label="Styles" name="styles" />
        <TextAreaField label="Bio" name="bio" />
        <label className="flex items-center gap-2 font-mono text-label uppercase tracking-[0.16em] text-ink-faint">
          <input name="showcase" type="checkbox" className="accent-signal" />
          Showcase artist
        </label>
        <ProvenanceFields />
      </FormGrid>
      <div className="mt-4">
        <SubmitButton>Create</SubmitButton>
      </div>
    </form>
  );
}

export function ArtistsList({
  artists,
  loaded,
  onUpdate,
  onDelete,
}: {
  artists: ArtistRecord[];
  loaded: boolean;
  onUpdate: (id: string, input: UpdateArtistInput) => Promise<boolean>;
  onDelete: (id: string) => Promise<boolean>;
}) {
  return (
    <section aria-labelledby="artists-heading">
      <h2
        id="artists-heading"
        className="font-display text-2xl uppercase leading-none text-ink"
      >
        Artists
      </h2>
      {loaded && artists.length === 0 ? (
        <p className="mt-2 text-body text-ink-dim">No artists yet.</p>
      ) : null}
      <ol className="mt-2">
        {artists.map((artist) => (
          <li
            key={artist.id}
            aria-label={`${artist.name} artist record`}
            className="border-b border-rule py-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="font-display text-xl uppercase text-ink">
                  {artist.name}
                </h3>
                <p className="font-mono text-label uppercase tracking-[0.14em] text-ink-faint">
                  {artist.styles.join(" / ")}
                  {artist.showcase ? " / showcase" : ""}
                </p>
              </div>
              <DeleteButton
                onClick={() => {
                  if (confirmDelete(artist.name)) {
                    void onDelete(artist.id);
                  }
                }}
              />
            </div>
            <SourceTrustLine source={artist.source} />
            <details className="mt-3">
              <summary className="pressable flex min-h-9 w-fit cursor-pointer items-center py-2.5 font-mono text-label uppercase tracking-[0.14em] text-signal pointer-coarse:min-h-11 pointer-coarse:py-3.5">
                Edit
              </summary>
              <form
                aria-label={`Edit ${artist.name}`}
                className="mt-3"
                onSubmit={handleFormSubmit((form) =>
                  onUpdate(artist.id, {
                    name: formValue(form, "name"),
                    styles: csv(formValue(form, "styles")),
                    bio: formValue(form, "bio"),
                    showcase: form.get("showcase") === "on",
                    source: provenanceFromForm(form),
                  }),
                )}
              >
                <FormGrid>
                  <Field
                    label="Artist name"
                    name="name"
                    defaultValue={artist.name}
                  />
                  <Field
                    label="Styles"
                    name="styles"
                    defaultValue={artist.styles.join(", ")}
                  />
                  <TextAreaField
                    label="Bio"
                    name="bio"
                    defaultValue={artist.bio}
                  />
                  <label className="flex items-center gap-2 font-mono text-label uppercase tracking-[0.16em] text-ink-faint">
                    <input
                      name="showcase"
                      type="checkbox"
                      defaultChecked={artist.showcase}
                      className="accent-signal"
                    />
                    Showcase artist
                  </label>
                  <ProvenanceFields provenance={artist.source} />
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
