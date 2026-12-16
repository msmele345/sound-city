"use client";

import { useId, type KeyboardEvent, type RefObject } from "react";

import { Button } from "@/components/ui/button";

import type { CatalogEvent, CatalogVenue } from "./types";

function includesNormalized(fields: readonly string[], query: string) {
  const normalized = query.trim().toLowerCase();
  if (!normalized) return true;
  return fields.some((field) => field.toLowerCase().includes(normalized));
}

export function matchesEventQuery(event: CatalogEvent, query: string): boolean {
  return includesNormalized(
    [
      event.title,
      event.venue.name,
      event.venue.neighborhood,
      ...event.artists.map((artist) => artist.name),
    ],
    query,
  );
}

export function matchesVenueQuery(venue: CatalogVenue, query: string): boolean {
  return includesNormalized(
    [
      venue.name,
      venue.neighborhood,
      venue.address,
      ...venue.signals.map((signal) => signal.value),
    ],
    query,
  );
}

export function QuickSearch({
  label,
  placeholder,
  value,
  onChange,
  inputRef,
}: {
  label: string;
  placeholder?: string;
  value: string;
  onChange(value: string): void;
  inputRef: RefObject<HTMLInputElement | null>;
}) {
  const inputId = useId();

  function clear() {
    onChange("");
    inputRef.current?.focus();
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Escape" && value.length > 0) {
      event.preventDefault();
      onChange("");
    }
  }

  return (
    <div className="min-w-0">
      <label
        htmlFor={inputId}
        className="block font-mono text-label uppercase tracking-[0.18em] text-ink-faint"
      >
        {label}
      </label>
      <div className="mt-1.5 flex min-w-0 items-stretch gap-2 sm:mt-2">
        <input
          ref={inputRef}
          id={inputId}
          type="search"
          enterKeyHint="search"
          autoComplete="off"
          spellCheck={false}
          placeholder={placeholder}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          onKeyDown={handleKeyDown}
          className="min-h-9 min-w-0 flex-1 border border-rule bg-bg px-3 py-1 font-sans! text-body! normal-case tracking-normal text-ink placeholder:text-ink-faint pointer-coarse:min-h-11 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-signal [&::-webkit-search-cancel-button]:appearance-none"
        />
        {value.length > 0 ? <Button onClick={clear}>Clear</Button> : null}
      </div>
    </div>
  );
}
