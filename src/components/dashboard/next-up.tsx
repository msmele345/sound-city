"use client";

import Link from "next/link";
import { useMemo } from "react";

import { compareStartsAt } from "@/lib/starts-at";
import { formatEventDate, formatEventTime } from "@/components/ui/format";
import { LoadError } from "@/components/ui/load-error";
import { LoadingRows } from "@/components/ui/loading-rows";
import { SectionMark } from "@/components/ui/section-mark";

import { EventTitle } from "./event-row";
import type { EventFeedState } from "./types";

export function NextUp({
  feed,
  onRetry,
}: {
  feed: EventFeedState;
  onRetry(): void;
}) {
  const events = useMemo(
    () =>
      feed.events.toSorted((a, b) => compareStartsAt(a.startsAt, b.startsAt)).slice(0, 5),
    [feed.events],
  );

  return (
    <section
      id="next-up"
      aria-labelledby="next-up-heading"
      className="min-w-0 scroll-mt-24"
    >
      <SectionMark id="next-up-heading" title="Next up" index="Feed / 03" />
      {feed.status === "loading" ? (
        <LoadingRows label="Loading next events" variant="next" />
      ) : feed.status === "error" ? (
        <LoadError
          message="Event feed is unavailable. Source-verified listings will return here."
          onRetry={onRetry}
        />
      ) : events.length === 0 ? (
        <p className="border-b border-rule py-5 text-body text-ink-dim">
          No upcoming Chicago events are verified yet.
        </p>
      ) : (
        <ol className="mt-1">
          {events.map((event) => (
            <li key={event.id} className="border-b border-rule py-4">
              <EventTitle
                event={event}
                heading="h3"
                className="font-display text-2xl uppercase leading-none text-ink"
              />
              <p className="mt-2 font-mono text-meta uppercase tracking-[0.12em] text-ink-dim">
                {formatEventDate(event.startsAt)}
                <span className="text-ink-faint"> / </span>
                {formatEventTime(event.startsAt)}
                <span className="text-ink-faint"> / </span>
                {event.venue.name}
                <span className="text-ink-faint"> / </span>
                {event.venue.neighborhood}
              </p>
            </li>
          ))}
        </ol>
      )}
      <Link
        href="/events"
        className="mt-4 inline-flex min-h-9 items-center font-mono text-label uppercase tracking-[0.16em] text-signal pointer-coarse:min-h-11 hover:text-ink"
      >
        All events
      </Link>
    </section>
  );
}
