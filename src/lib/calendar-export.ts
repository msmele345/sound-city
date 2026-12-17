import { parseStartsAt } from "./chicago-time";
import { parseHttpUrl } from "./http-url";

const chicagoTimeZone = "America/Chicago";
const defaultDurationHours = 3;
const hourMs = 60 * 60 * 1000;
const maxOctetsPerLine = 75;
const utf8Encoder = new TextEncoder();

export type CalendarExportEvent = {
  id: string;
  title: string;
  startsAt: string;
  venueName?: string;
  neighborhood?: string;
  address?: string;
  /** Verified provenance URL (matches EventSnapshot.sourceUrl). */
  sourceUrl?: string;
};

export type CalendarInvite = {
  filename: string;
  content: string;
};

export type BuildCalendarInviteOptions = {
  now?: Date;
  durationHours?: number;
};

function formatUtcTimestamp(date: Date): string {
  const pad = (value: number) => String(value).padStart(2, "0");
  return [
    date.getUTCFullYear(),
    pad(date.getUTCMonth() + 1),
    pad(date.getUTCDate()),
    "T",
    pad(date.getUTCHours()),
    pad(date.getUTCMinutes()),
    pad(date.getUTCSeconds()),
    "Z",
  ].join("");
}

function formatChicagoDate(date: Date): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: chicagoTimeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

function escapeIcsText(value: string): string {
  return value
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, "")
    .replace(/\\/g, "\\\\")
    .replace(/\r\n|\r|\n/g, "\\n")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,");
}

function sanitizeUidPart(id: string, fallbackSlug: string): string {
  const cleaned = id
    .trim()
    .replace(/[^a-zA-Z0-9._-]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return cleaned || fallbackSlug;
}

function foldIcsLine(line: string): string {
  if (utf8Encoder.encode(line).length <= maxOctetsPerLine) {
    return line;
  }

  const folded: string[] = [];
  let current = "";
  let currentBytes = 0;

  for (const char of line) {
    const charBytes = utf8Encoder.encode(char).length;
    if (currentBytes + charBytes > maxOctetsPerLine) {
      folded.push(current);
      current = ` ${char}`;
      currentBytes = 1 + charBytes;
    } else {
      current += char;
      currentBytes += charBytes;
    }
  }

  if (current) {
    folded.push(current);
  }

  return folded.join("\r\n");
}

function sanitizeFilenameSlug(title: string): string {
  const normalized = title
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 64)
    .replace(/-+$/g, "");
  return normalized || "sound-city-event";
}

export function buildCalendarInvite(
  event: CalendarExportEvent,
  options: BuildCalendarInviteOptions = {},
): CalendarInvite | null {
  const start = parseStartsAt(event.startsAt);
  if (!start) return null;

  const durationHours = options.durationHours ?? defaultDurationHours;
  const end = new Date(start.getTime() + durationHours * hourMs);
  const stamp = options.now ?? new Date();
  const title = event.title.trim() || "Chicago Event";
  const slug = sanitizeFilenameSlug(title);
  const uidPart = sanitizeUidPart(event.id, slug);
  const locationParts = [event.venueName, event.address, event.neighborhood]
    .map((part) => part?.trim() ?? "")
    .filter(Boolean);
  const provenanceUrl = event.sourceUrl ? parseHttpUrl(event.sourceUrl.trim())?.href ?? null : null;

  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Sound City//Chicago Events//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "BEGIN:VEVENT",
    `UID:${uidPart}@soundcity.chicago`,
    `DTSTAMP:${formatUtcTimestamp(stamp)}`,
    `DTSTART:${formatUtcTimestamp(start)}`,
    `DTEND:${formatUtcTimestamp(end)}`,
    `SUMMARY:${escapeIcsText(title)}`,
  ];

  if (locationParts.length > 0) {
    lines.push(`LOCATION:${escapeIcsText(locationParts.join(", "))}`);
  }

  if (provenanceUrl) {
    lines.push(`URL:${provenanceUrl}`);
    lines.push(`DESCRIPTION:${escapeIcsText(`Verified event page: ${provenanceUrl}`)}`);
  }

  lines.push("END:VEVENT", "END:VCALENDAR");

  const filename = `${slug}-${formatChicagoDate(start)}.ics`;
  return {
    filename,
    content: `${lines.map(foldIcsLine).join("\r\n")}\r\n`,
  };
}

export function downloadIcsFile(filename: string, content: string): boolean {
  if (
    typeof document === "undefined" ||
    typeof URL === "undefined" ||
    typeof URL.createObjectURL !== "function"
  ) {
    return false;
  }

  const blob = new Blob([content], { type: "text/calendar;charset=utf-8" });
  const objectUrl = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = objectUrl;
  link.download = filename;
  link.style.display = "none";
  document.body.appendChild(link);
  link.click();
  link.remove();
  const revoke =
    typeof URL.revokeObjectURL === "function" ? URL.revokeObjectURL.bind(URL) : null;
  if (revoke) {
    globalThis.setTimeout(() => revoke(objectUrl), 0);
  }
  return true;
}
