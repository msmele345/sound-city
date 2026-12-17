"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";

import { isHttpUrl } from "@/lib/http-url";
import { Button } from "@/components/ui/button";
import { formatEventDate, formatEventTime } from "@/components/ui/format";
import { feedbackMs, prefersReducedMotion } from "@/components/ui/motion";
import { SourceTrustLine } from "@/components/ui/source-trust-line";

import { artistHref, venueHref } from "./catalog-links";
import { MatchMeter } from "./match-meter";
import type { CatalogEvent } from "./types";

export function EventTitle({
  event,
  className,
  heading: Heading,
}: {
  event: CatalogEvent;
  className: string;
  heading: "h3" | "h4" | "h5";
}) {
  if (!isHttpUrl(event.source.url)) {
    return <Heading className={className}>{event.title}</Heading>;
  }

  return (
    <Heading className={className}>
      <a
        href={event.source.url}
        target="_blank"
        rel="noreferrer"
        className="transition-colors duration-150 hover:text-signal"
      >
        {event.title}
      </a>
    </Heading>
  );
}

type EventRowProps = {
  event: CatalogEvent;
  variant: "recommendation" | "feed" | "compact" | "saved";
  index?: number;
  reason?: string;
  score?: number;
  saved?: boolean;
  dismissed?: boolean;
  attended?: boolean;
  onSave?: () => void;
  onDismiss?: () => void;
  onRestore?: () => void;
  onAttend?: () => void;
  onCalendar?: () => void;
  /** Nested upcoming rows. Venue lists omit the venue name; artist lists include it. */
  compact?: "venue" | "artist";
  /** Visual-only exit. Hidden from assistive tech while the row leaves. */
  exiting?: boolean;
};

function SaveButton({
  saved,
  onSave,
  children,
}: {
  saved: boolean;
  onSave?: () => void;
  children: string;
}) {
  const [confirming, setConfirming] = useState(false);
  const timer = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timer.current !== null) window.clearTimeout(timer.current);
    };
  }, []);

  return (
    <Button
      variant="quiet"
      aria-pressed={saved}
      confirming={confirming}
      onClick={() => {
        onSave?.();
        if (prefersReducedMotion()) return;
        setConfirming(true);
        if (timer.current !== null) window.clearTimeout(timer.current);
        timer.current = window.setTimeout(() => setConfirming(false), feedbackMs);
      }}
    >
      {children}
    </Button>
  );
}

function CalendarButton({
  title,
  onCalendar,
}: {
  title: string;
  onCalendar: () => void;
}) {
  const cleanTitle = title.trim();
  const label = cleanTitle ? `Add ${cleanTitle} to calendar` : "Add to calendar";

  return (
    <Button variant="quiet" aria-label={label} onClick={onCalendar}>
      Calendar
    </Button>
  );
}

const crossLinkClass =
  "inline-flex min-h-9 min-w-9 max-w-full items-center break-words underline decoration-rule-strong underline-offset-4 transition-colors duration-150 pointer-coarse:min-h-11 pointer-coarse:min-w-11 hover:text-signal hover:decoration-signal focus-visible:text-signal";

function VenueName({
  venue,
  className,
}: {
  venue: CatalogEvent["venue"];
  className?: string;
}) {
  const href = venueHref(venue.slug);
  if (!href) {
    return <span>{venue.name}</span>;
  }

  return (
    <Link
      href={href}
      aria-label={`${venue.name} on Venues`}
      className={className ? `${crossLinkClass} ${className}` : crossLinkClass}
    >
      {venue.name}
    </Link>
  );
}

function ArtistLineup({
  artists,
}: {
  artists: CatalogEvent["artists"];
}) {
  if (artists.length === 0) return null;

  return (
    <p className="mt-1 flex flex-wrap items-center gap-x-1.5 text-body text-ink-dim">
      {artists.map((artist, artistIndex) => {
        const href = artistHref(artist.slug);
        const separator =
          artistIndex < artists.length - 1 ? (
            <span aria-hidden className="text-ink-faint">
              ,
            </span>
          ) : null;

        return (
          <span
            key={`${artist.slug ?? artist.name}-${artistIndex}`}
            className="inline-flex max-w-full items-center"
          >
            {href ? (
              <Link
                href={href}
                aria-label={`${artist.name} on Artists`}
                className={crossLinkClass}
              >
                {artist.name}
              </Link>
            ) : (
              artist.name
            )}
            {separator}
          </span>
        );
      })}
    </p>
  );
}

export function EventRow({
  event,
  variant,
  index = 0,
  reason,
  score,
  saved = false,
  dismissed = false,
  attended = false,
  onSave,
  onDismiss,
  onRestore,
  onAttend,
  onCalendar,
  compact = "venue",
  exiting = false,
}: EventRowProps) {
  if (variant === "recommendation") {
    return (
      <li
        aria-hidden={exiting || undefined}
        inert={exiting || undefined}
        className={`${exiting ? "row-leave" : "rise"} group grid grid-cols-1 gap-y-3 border-b border-rule py-6 transition-colors duration-150 hover:bg-panel/60 sm:grid-cols-[auto_1fr] sm:gap-x-8`}
        style={{ animationDelay: `${120 + index * 70}ms` }}
      >
        <span className="font-display text-4xl leading-none text-ink-faint transition-colors duration-150 group-hover:text-signal sm:text-5xl">
          {String(index + 1).padStart(2, "0")}
        </span>
        <div className="min-w-0">
          <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
            <EventTitle
              event={event}
              heading="h3"
              className="min-w-0 break-words font-display text-2xl uppercase leading-none tracking-[0.01em] text-ink sm:text-3xl"
            />
            <p className="font-mono text-meta uppercase tracking-[0.12em] text-ink-dim">
              {formatEventDate(event.startsAt)}
              <span className="text-ink-faint"> &middot; </span>
              {formatEventTime(event.startsAt)}
            </p>
          </div>
          <p className="mt-1 flex flex-wrap items-center gap-x-1.5 font-mono text-meta uppercase tracking-[0.12em] text-ink-dim">
            <VenueName venue={event.venue} />
            <span aria-hidden className="text-ink-faint">
              /
            </span>
            <span>{event.venue.neighborhood}</span>
          </p>
          <ArtistLineup artists={event.artists} />
          <p className="mt-2 max-w-xl text-body text-ink-dim">
            {reason}
          </p>
          <SourceTrustLine source={event.source} />
          <div className="mt-4 flex max-w-full flex-col items-start gap-x-4 gap-y-2 sm:flex-row sm:flex-wrap sm:items-center">
            {score !== undefined ? <MatchMeter score={score} /> : null}
            <SaveButton saved={saved} onSave={onSave}>
              {saved ? "Saved" : "Save"}
            </SaveButton>
            <Button variant="quiet" onClick={onDismiss}>
              Dismiss
            </Button>
            <Button variant="quiet" onClick={onAttend}>
              Mark attended
            </Button>
            {onCalendar && !dismissed ? (
              <CalendarButton title={event.title} onCalendar={onCalendar} />
            ) : null}
          </div>
        </div>
      </li>
    );
  }

  if (variant === "saved") {
    return (
      <li className="border-b border-rule py-5">
        <EventTitle
          event={event}
          heading="h3"
          className="min-w-0 break-words font-display text-2xl uppercase leading-none tracking-[0.01em] text-ink"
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
        <div className="mt-4 flex max-w-full flex-col items-start gap-x-4 gap-y-2 sm:flex-row sm:flex-wrap sm:items-center">
          {onSave ? (
            <SaveButton saved={saved} onSave={onSave}>
              {saved ? "Saved" : "Save"}
            </SaveButton>
          ) : null}
          {onRestore ? (
            <Button variant="quiet" onClick={onRestore}>
              Restore
            </Button>
          ) : null}
          {onAttend ? (
            <Button
              variant={attended ? "pressed" : "quiet"}
              aria-pressed={attended}
              onClick={onAttend}
            >
              Attended
            </Button>
          ) : null}
          {onCalendar && !dismissed ? (
            <CalendarButton title={event.title} onCalendar={onCalendar} />
          ) : null}
        </div>
      </li>
    );
  }

  if (variant === "feed") {
    return (
      <li
        className={`grid grid-cols-1 items-start gap-3 border-b border-rule py-5 sm:grid-cols-[5.5rem_minmax(0,1.6fr)_minmax(7rem,0.7fr)_9.5rem] sm:gap-x-6${
          dismissed ? " row-dismissed" : ""
        }`}
      >
        <p className="font-mono text-meta uppercase tracking-[0.08em] text-ink">
          {formatEventTime(event.startsAt)}
        </p>
        <div className="min-w-0">
          <EventTitle
            event={event}
            heading="h3"
            className="min-w-0 break-words font-display text-2xl uppercase leading-none tracking-[0.01em] text-ink"
          />
          <p className="mt-1 flex flex-wrap items-center gap-x-1.5 font-mono text-meta uppercase tracking-[0.12em] text-ink-dim">
            <VenueName venue={event.venue} />
            <span aria-hidden className="text-ink-faint">
              /
            </span>
            <span>{event.venue.neighborhood}</span>
          </p>
          <ArtistLineup artists={event.artists} />
          <SourceTrustLine source={event.source} />
        </div>
        <p className="font-mono text-meta uppercase tracking-[0.14em] text-ink-faint">
          {event.styles.join(" / ")}
        </p>
        <div className="flex max-w-full flex-col items-start gap-2 sm:w-full sm:items-stretch">
          <SaveButton saved={saved} onSave={onSave}>
            {saved ? "Saved" : "Save"}
          </SaveButton>
          {dismissed ? (
            <Button variant="quiet" onClick={onRestore}>
              Restore
            </Button>
          ) : (
            <Button variant="quiet" onClick={onDismiss}>
              Dismiss
            </Button>
          )}
          <Button
            variant={attended ? "pressed" : "quiet"}
            aria-pressed={attended}
            onClick={onAttend}
          >
            Attended
          </Button>
          {onCalendar && !dismissed ? (
            <CalendarButton title={event.title} onCalendar={onCalendar} />
          ) : null}
        </div>
      </li>
    );
  }

  const Heading = compact === "artist" ? "h5" : "h4";

  return (
    <li className="border-t border-rule py-3">
      <EventTitle
        event={event}
        heading={Heading}
        className="font-display text-xl uppercase leading-none text-ink"
      />
      <p className="mt-1 flex flex-wrap items-center gap-x-1.5 font-mono text-meta uppercase tracking-[0.13em] text-ink-faint">
        <span>{formatEventDate(event.startsAt)}</span>
        <span aria-hidden className="text-ink-faint">
          /
        </span>
        <span>{formatEventTime(event.startsAt)}</span>
        {compact === "artist" ? (
          <>
            <span aria-hidden className="text-ink-faint">
              /
            </span>
            <VenueName venue={event.venue} className="text-ink-dim" />
          </>
        ) : null}
      </p>
      {compact === "venue" ? <ArtistLineup artists={event.artists} /> : null}
      <SourceTrustLine source={event.source} />
    </li>
  );
}
