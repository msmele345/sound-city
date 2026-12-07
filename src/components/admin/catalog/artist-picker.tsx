"use client";

import { useId, useRef, useState, type Ref } from "react";

import { Chip } from "@/components/ui/chip";

import { csv } from "./form-primitives";
import { formValue } from "../form-primitives";
import type { CatalogChoice } from "./types";

const artistSlugsField = "artistSlugs";

/**
 * The catalog's artists as checkboxes. The chosen slugs travel in a hidden
 * `artistSlugs` field, in the order they were chosen.
 */
export function ArtistPicker({
  artists,
  defaultSlugs = [],
  error,
  firstChipRef,
  onChange,
}: {
  artists: readonly CatalogChoice[];
  defaultSlugs?: readonly string[];
  error?: string | null;
  firstChipRef?: Ref<HTMLInputElement>;
  onChange?(): void;
}) {
  const errorId = useId();
  const [selected, setSelected] = useState<string[]>([...defaultSlugs]);

  function toggle(slug: string, checked: boolean) {
    setSelected((current) =>
      checked ? [...current, slug] : current.filter((item) => item !== slug),
    );
    onChange?.();
  }

  return (
    <div className="sm:col-span-2">
      <fieldset
        aria-describedby={error ? errorId : undefined}
        className="min-w-0"
      >
        <legend className="float-left mb-1 w-full font-mono text-label uppercase tracking-[0.16em] text-ink-faint">
          Artists
        </legend>
        <div className="clear-left flex max-h-56 flex-wrap gap-2 overflow-y-auto">
          {artists.map((artist, index) => {
            const chosen = selected.includes(artist.slug);
            return (
              <Chip
                key={artist.slug}
                ref={index === 0 ? firstChipRef : undefined}
                pressed={chosen}
                checked={chosen}
                onChange={(event) => toggle(artist.slug, event.target.checked)}
              >
                {artist.name}
              </Chip>
            );
          })}
        </div>
        <input type="hidden" name={artistSlugsField} value={selected.join(",")} />
      </fieldset>
      {error ? (
        <p id={errorId} className="mt-2 text-meta text-ink">
          {error}
        </p>
      ) : null}
    </div>
  );
}

/**
 * Checks that at least one artist is chosen. `readSlugs` gives the chosen
 * slugs, or null after showing why and moving focus to the first artist.
 */
export function useArtistSlugs() {
  const firstChipRef = useRef<HTMLInputElement>(null);
  const [error, setError] = useState<string | null>(null);

  function readSlugs(form: FormData) {
    const slugs = csv(formValue(form, artistSlugsField));
    if (slugs.length === 0) {
      setError("Choose at least one artist.");
      firstChipRef.current?.focus();
      return null;
    }
    setError(null);
    return slugs;
  }

  return {
    readSlugs,
    pickerProps: {
      error,
      firstChipRef,
      onChange: () => setError(null),
    },
  };
}
