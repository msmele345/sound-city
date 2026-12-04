const chicagoTimeZone = "America/Chicago";
const minute = 60 * 1000;
const day = 24 * 60 * minute;

const chicagoParts = new Intl.DateTimeFormat("en-US", {
  timeZone: chicagoTimeZone,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

// ISO 8601, or Postgres `timestamptz` text ("2026-05-22 02:00:00+00"). Safari
// rejects the Postgres form, so it is rewritten as ISO before parsing.
const timestampPattern =
  /^(\d{4}-\d{2}-\d{2})[T ](\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?)(Z|[+-]\d{2}(?::?\d{2})?)$/i;

/** The instant a stored start time names, or null when it names none. */
export function parseStartsAt(startsAt: string) {
  const match = startsAt.trim().match(timestampPattern);
  if (!match) return null;
  const [, date, time, offset] = match;
  const isoTime = time.replace(/(\.\d{3})\d+$/, "$1");
  const isoOffset = /^z$/i.test(offset)
    ? "Z"
    : `${offset.slice(0, 3)}:${offset.slice(3).replace(":", "") || "00"}`;
  const instant = new Date(`${date}T${isoTime}${isoOffset}`);
  return Number.isNaN(instant.getTime()) ? null : instant;
}

/**
 * The Chicago wall-clock date and time of a stored start, as a
 * datetime-local value ("2026-05-21T21:00"). Empty when it cannot be read.
 */
export function chicagoInputValue(startsAt: string) {
  const instant = parseStartsAt(startsAt);
  return instant ? wallClock(instant.getTime()) : "";
}

export type ChicagoStartResult =
  | { ok: true; startsAt: string }
  | { ok: false; error: string };

/**
 * The UTC timestamp for a Chicago datetime-local value.
 *
 * - Unchanged from `original` (same Chicago minute): the original moment,
 *   seconds and all, even in the repeated fall-back hour.
 * - Repeated when clocks fall back: the first occurrence.
 * - Skipped when clocks spring forward: an error.
 */
export function chicagoStartToUtc(
  value: string,
  original?: string,
): ChicagoStartResult {
  const originalInstant = original ? parseStartsAt(original) : null;
  if (originalInstant && wallClock(originalInstant.getTime()) === value) {
    return { ok: true, startsAt: originalInstant.toISOString() };
  }

  const asUtc = wallClockAsUtc(value);
  if (asUtc === null) {
    return { ok: false, error: "Enter a start date and time." };
  }

  // Chicago's offset a day either side: two offsets only when a clock change
  // falls between them. Keep the candidates that land on this wall-clock time.
  const offsets = new Set([
    chicagoOffset(asUtc - day),
    chicagoOffset(asUtc + day),
  ]);
  const matches = [...offsets]
    .map((offset) => asUtc - offset)
    .filter((instant) => wallClock(instant) === value)
    .toSorted((a, b) => a - b);

  if (matches.length === 0) {
    return {
      ok: false,
      error:
        "That time does not exist in Chicago: clocks skip from 2:00 to 3:00 AM that night. Choose another start time.",
    };
  }
  return { ok: true, startsAt: new Date(matches[0]).toISOString() };
}

function wallClock(instant: number) {
  const parts = Object.fromEntries(
    chicagoParts.formatToParts(instant).map((part) => [part.type, part.value]),
  );
  return `${parts.year}-${parts.month}-${parts.day}T${parts.hour}:${parts.minute}`;
}

/** A datetime-local value read as if it were UTC, in milliseconds. */
function wallClockAsUtc(value: string) {
  const match = value.match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/);
  if (!match) return null;
  const [year, month, date, hours, minutes] = match.slice(1).map(Number);
  return Date.UTC(year, month - 1, date, hours, minutes);
}

/** Chicago's UTC offset at a whole-minute instant, in milliseconds (-5h in summer). */
function chicagoOffset(instant: number) {
  return wallClockAsUtc(wallClock(instant))! - instant;
}
