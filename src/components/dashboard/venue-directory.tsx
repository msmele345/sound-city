"use client";

import { useMemo, useRef, useState } from "react";

import { compareStartsAt } from "@/lib/starts-at";
import { Button } from "@/components/ui/button";
import { formatSignalCategory } from "@/components/ui/format";
import { LoadError } from "@/components/ui/load-error";
import { LoadingRows } from "@/components/ui/loading-rows";
import { SourceTrustLine } from "@/components/ui/source-trust-line";

import { venueAnchorId } from "./catalog-links";
import { EventRow } from "./event-row";
import { matchesVenueQuery, QuickSearch } from "./quick-search";
import type { CatalogEvent, EventFeedState, VenueDirectoryState } from "./types";

function VenueUpcoming({
  events,
  feedStatus,
}: {
  events: CatalogEvent[];
  feedStatus: EventFeedState["status"];
}) {
  const [open, setOpen] = useState(false);
  const sorted = useMemo(
    () => events.toSorted((a, b) => compareStartsAt(a.startsAt, b.startsAt)),
    [events],
  );
  const next = sorted[0];
  const rest = sorted.slice(1);

  return (
    <div className="mt-4 border-t border-rule pt-4">
      <h4 className="font-mono text-label uppercase tracking-[0.18em] text-ink-faint">
        Upcoming events
      </h4>
      {feedStatus === "loading" ? (
        <LoadingRows label="Waiting on verified event feed" variant="compact" count={1} />
      ) : !next ? (
        <p className="mt-3 text-body text-ink-dim">
          No upcoming events are attached to this venue yet.
        </p>
      ) : (
        <>
          <p className="mt-3 font-mono text-meta uppercase tracking-[0.14em] text-ink-dim">
            {sorted.length} upcoming
          </p>
          <ol className="mt-2">
            <EventRow event={next} variant="compact" compact="venue" />
            {open
              ? rest.map((event) => (
                  <EventRow
                    key={event.id}
                    event={event}
                    variant="compact"
                    compact="venue"
                  />
                ))
              : null}
          </ol>
          {rest.length > 0 ? (
            <Button
              aria-expanded={open}
              onClick={() => setOpen((current) => !current)}
            >
              {open ? "Hide the rest" : `Show ${rest.length} more`}
            </Button>
          ) : null}
        </>
      )}
    </div>
  );
}

export function VenueDirectory({
  directory,
  feed,
  onRetry,
}: {
  directory: VenueDirectoryState;
  feed: EventFeedState;
  onRetry(): void;
}) {
  const searchInput = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState("");
  const trimmedQuery = query.trim();
  const visibleVenues = useMemo(
    () =>
      trimmedQuery
        ? directory.venues.filter((venue) => matchesVenueQuery(venue, trimmedQuery))
        : directory.venues,
    [directory.venues, trimmedQuery],
  );

  function clearQuery() {
    setQuery("");
    searchInput.current?.focus();
  }

  if (directory.status === "loading") {
    return <LoadingRows label="Loading venue directory" variant="venue" />;
  }

  if (directory.status === "error") {
    return (
      <LoadError
        message="Venue signals are unavailable. Curated room context will return here."
        onRetry={onRetry}
      />
    );
  }

  if (directory.venues.length === 0) {
    return (
      <p className="border-b border-rule py-5 text-body text-ink-dim">
        No Chicago venues are verified yet.
      </p>
    );
  }

  return (
    <>
      <div className="mt-4 sm:max-w-md">
        <QuickSearch
          label="Filter venues"
          placeholder="Venue, neighborhood, address, or signal"
          value={query}
          onChange={setQuery}
          inputRef={searchInput}
        />
      </div>
      {visibleVenues.length === 0 ? (
        <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-3 border-b border-rule py-5">
          <p className="text-body text-ink">
            {`No venue matches for "${trimmedQuery}".`}
          </p>
          <Button onClick={clearQuery}>Clear filter</Button>
        </div>
      ) : (
        <ol className="mt-4 grid grid-cols-1 lg:grid-cols-2 lg:gap-8">
          {visibleVenues.map((venue, i) => {
        const upcomingEvents =
          feed.status === "ready"
            ? feed.events.filter(
                (event) =>
                  event.venue.slug === venue.slug ||
                  event.venue.name === venue.name,
              )
            : [];

        return (
          <li
            key={venue.id}
            id={venueAnchorId(venue.slug)}
            tabIndex={-1}
            className="scroll-mt-36 sm:scroll-mt-24 border-b border-rule py-5 outline-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-signal lg:border lg:p-5"
          >
            <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
              <h3 className="font-display text-3xl uppercase leading-none text-ink">
                {venue.name}
              </h3>
              <span className="font-mono text-label uppercase tracking-[0.14em] text-ink-faint">
                {String(i + 1).padStart(2, "0")}
              </span>
            </div>
            <p className="mt-2 font-mono text-meta uppercase tracking-[0.13em] text-ink-faint">
              {venue.neighborhood}
              {venue.capacity ? (
                <>
                  <span className="text-ink-faint"> / </span>
                  {venue.capacity} cap
                </>
              ) : null}
            </p>
            <p className="mt-3 text-body text-ink-dim">
              {venue.address}
            </p>
            <SourceTrustLine source={venue.source} />

            {venue.signals.length > 0 ? (
              <dl className="mt-4">
                {venue.signals.map((signal) => (
                  <div
                    key={signal.id}
                    className="grid gap-2 border-t border-rule py-3 font-mono text-meta sm:grid-cols-[5rem_1fr]"
                  >
                    <dt className="uppercase tracking-[0.16em] text-ink-faint">
                      {formatSignalCategory(signal.category)}
                    </dt>
                    <dd className="font-sans text-body normal-case tracking-normal text-ink-dim">
                      {signal.value}
                    </dd>
                  </div>
                ))}
              </dl>
            ) : null}

            <VenueUpcoming events={upcomingEvents} feedStatus={feed.status} />
          </li>
        );
      })}
        </ol>
      )}
    </>
  );
}
