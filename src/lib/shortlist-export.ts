import { parseStartsAt } from "./chicago-time";
import { isHttpUrl } from "./http-url";
import type { EventSnapshot } from "./recommendations";
import { compareStartsAt } from "./starts-at";

export type ShortlistEvent = Pick<
  EventSnapshot,
  "title" | "startsAt" | "venueName" | "sourceUrl"
>;

const chicagoScheduleFormatter = new Intl.DateTimeFormat("en-US", {
  timeZone: "America/Chicago",
  weekday: "short",
  month: "short",
  day: "numeric",
  hour: "numeric",
  minute: "2-digit",
  hour12: true,
});

function formatChicagoSchedule(startsAt: string) {
  const instant = parseStartsAt(startsAt) ?? new Date(startsAt);
  if (Number.isNaN(instant.getTime())) return "";

  const parts = Object.fromEntries(
    chicagoScheduleFormatter
      .formatToParts(instant)
      .map((part) => [part.type, part.value]),
  );

  return `${parts.weekday} ${parts.month} ${parts.day} · ${parts.hour}:${parts.minute} ${parts.dayPeriod}`;
}

function compareShortlistStartsAt(a: string, b: string) {
  const aTime = parseStartsAt(a)?.getTime();
  const bTime = parseStartsAt(b)?.getTime();
  if (aTime !== undefined && bTime !== undefined) {
    return aTime - bTime;
  }
  return compareStartsAt(a, b);
}

export function formatShortlist(events: readonly ShortlistEvent[]) {
  return events
    .toSorted((a, b) => compareShortlistStartsAt(a.startsAt, b.startsAt))
    .map((event) => {
      const when = formatChicagoSchedule(event.startsAt);
      const provenanceUrl = event.sourceUrl.trim();
      const urlSuffix = isHttpUrl(provenanceUrl) ? ` (${provenanceUrl})` : "";
      const summary = `${event.title.trim()} @ ${event.venueName.trim()}${urlSuffix}`;
      return when ? `${when} — ${summary}` : summary;
    })
    .join("\n");
}
