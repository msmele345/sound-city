"use client";

import { useMemo, useRef, useState } from "react";

import { compareStartsAt } from "@/lib/starts-at";
import { Button } from "@/components/ui/button";
import { LoadError } from "@/components/ui/load-error";
import { LoadingRows } from "@/components/ui/loading-rows";
import { SegmentedControl } from "@/components/ui/segmented-control";

import { chicagoDayKey, dayHeading, nextDateAfterTonight } from "./chicago-day";
import { useEventActions } from "./event-actions";
import { EventRow } from "./event-row";
import { groupFeedRows } from "./feed-rows";
import { NothingTonight } from "./nothing-tonight";
import { matchesEventQuery, QuickSearch } from "./quick-search";
import { StyleFilterControl, styleFilterOptions } from "./style-filter-control";
import {
  timeWindowFilter,
  timeWindowOptions,
  type TimeWindow,
} from "./time-window";
import type { EventFeedState } from "./types";

const windowPhrase = {
  tonight: "tonight",
  weekend: "this weekend",
  week: "in the next 7 days",
} as const;

export function EventDiscoveryFeed({
  feed,
  activeStyle,
  onStyleChange,
  timeWindow,
  timeWindowHref,
  onTimeWindowChange,
  onRetry,
}: {
  feed: EventFeedState;
  activeStyle: string;
  onStyleChange(style: string): void;
  timeWindow: TimeWindow;
  timeWindowHref(window: TimeWindow): string;
  onTimeWindowChange(window: TimeWindow): void;
  onRetry(): void;
}) {
  const eventActions = useEventActions();
  const windowControl = useRef<HTMLDivElement>(null);
  const searchInput = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState("");
  const trimmedQuery = query.trim();
  const events = useMemo(
    () =>
      feed.events.toSorted((a, b) => compareStartsAt(a.startsAt, b.startsAt)),
    [feed.events],
  );
  const styles = useMemo(() => styleFilterOptions(events), [events]);
  const styleEvents = useMemo(
    () =>
      activeStyle === "all"
        ? events
        : events.filter((event) => event.styles.includes(activeStyle)),
    [activeStyle, events],
  );
  const schedule = useMemo(() => {
    const now = new Date();
    const today = chicagoDayKey(now);
    const inWindow = timeWindowFilter(timeWindow, now);
    const windowEvents = styleEvents.filter((event) => inWindow(event.startsAt));
    const visibleEvents = trimmedQuery
      ? windowEvents.filter((event) => matchesEventQuery(event, trimmedQuery))
      : windowEvents;
    const windowCoversTonight = inWindow(now.toISOString());
    return {
      windowEvents,
      visibleEvents,
      nextAfterTonight:
        !trimmedQuery && windowCoversTonight
          ? nextDateAfterTonight(visibleEvents, now)
          : null,
      nextOutsideWindow: nextDateAfterTonight(styleEvents, now),
      groups: groupFeedRows(visibleEvents, (event) =>
        chicagoDayKey(new Date(event.startsAt)),
      ).map((group) => ({
        ...group,
        heading: dayHeading(group.label, today, group.rows[0].item.startsAt),
      })),
    };
  }, [styleEvents, timeWindow, trimmedQuery]);

  function showAllUpcoming() {
    onTimeWindowChange("all");
    windowControl.current
      ?.querySelector<HTMLInputElement>('input[value="all"]')
      ?.focus();
  }

  function clearQuery() {
    setQuery("");
    searchInput.current?.focus();
  }

  if (feed.status === "loading") {
    return <LoadingRows label="Loading Chicago event feed" variant="feed" />;
  }

  if (feed.status === "error") {
    return (
      <LoadError
        message="Event feed is unavailable. Source-verified listings will return here."
        onRetry={onRetry}
      />
    );
  }

  if (events.length === 0) {
    return (
      <p className="border-b border-rule py-5 text-body text-ink-dim">
        No upcoming Chicago events are verified yet.
      </p>
    );
  }

  const styleLabel = activeStyle === "all" ? "" : `${activeStyle} `;
  const windowSuffix = timeWindow === "all" ? "" : ` ${windowPhrase[timeWindow]}`;

  return (
    <>
      <div className="mt-3 grid gap-3 sm:mt-4 lg:grid-cols-[minmax(0,28rem)_minmax(0,1fr)] lg:items-end lg:gap-6">
        <div ref={windowControl} className="min-w-0">
          <SegmentedControl
            label="When"
            name="when"
            value={timeWindow}
            options={timeWindowOptions}
            onChange={onTimeWindowChange}
            phoneColumns={2}
          />
        </div>
        <QuickSearch
          label="Filter events"
          placeholder="Title, artist, venue, or neighborhood"
          value={query}
          onChange={setQuery}
          inputRef={searchInput}
        />
      </div>
      <StyleFilterControl
        styles={styles}
        activeStyle={activeStyle}
        onStyleChange={onStyleChange}
      />
      {styleEvents.length === 0 ? (
        <p className="border-b border-rule py-5 text-body text-ink-dim">
          No verified events match that style.
        </p>
      ) : timeWindow !== "all" && schedule.windowEvents.length === 0 ? (
        timeWindow === "tonight" && schedule.nextOutsideWindow ? (
          <NothingTonight
            message={`No verified ${styleLabel}events tonight.`}
            href={`${timeWindowHref("all")}#day-${schedule.nextOutsideWindow.dayKey}`}
            label={schedule.nextOutsideWindow.label}
          />
        ) : (
          <div className="flex flex-wrap items-center gap-x-4 gap-y-3 border-b border-rule py-5">
            <p className="text-body text-ink">
              No verified {styleLabel}events {windowPhrase[timeWindow]}.
            </p>
            <Button onClick={showAllUpcoming}>Show all upcoming events</Button>
          </div>
        )
      ) : schedule.visibleEvents.length === 0 ? (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-3 border-b border-rule py-5">
          <p className="text-body text-ink">
            {`No ${styleLabel}matches for "${trimmedQuery}"${windowSuffix}.`}
          </p>
          <Button onClick={clearQuery}>Clear filter</Button>
        </div>
      ) : (
        <div className="mt-2">
          {schedule.nextAfterTonight ? (
            <NothingTonight
              href={`${timeWindowHref(timeWindow)}#day-${schedule.nextAfterTonight.dayKey}`}
              label={schedule.nextAfterTonight.label}
            />
          ) : null}
          {schedule.groups.map((group) => (
            <section key={group.label} className="mt-8 first:mt-4">
              <h3
                id={`day-${group.label}`}
                tabIndex={-1}
                className="scroll-mt-24 border-b border-rule pb-2 font-display text-2xl uppercase leading-none text-ink outline-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-signal"
              >
                {group.heading}
              </h3>
              <ol>
                {group.rows.map(({ item: event, index }) => (
                  <EventRow
                    key={event.id}
                    event={event}
                    variant="feed"
                    index={index}
                    saved={eventActions.actions.savedEventIds.includes(event.id)}
                    dismissed={eventActions.actions.dismissedEventIds.includes(event.id)}
                    attended={eventActions.actions.attendedEventIds.includes(event.id)}
                    onSave={() => eventActions.save(event)}
                    onDismiss={() => eventActions.dismiss(event)}
                    onRestore={() => eventActions.restore(event)}
                    onAttend={() => eventActions.attend(event)}
                    onCalendar={() => eventActions.exportCalendar(event)}
                  />
                ))}
              </ol>
            </section>
          ))}
        </div>
      )}
    </>
  );
}
