import { parseStartsAt } from "@/lib/chicago-time";
import { parseHttpUrl } from "@/lib/http-url";

import type { VenueSignalCategory } from "./types";

export function formatEventDate(startsAt: string) {
  return new Intl.DateTimeFormat("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
    timeZone: "America/Chicago",
  }).format(new Date(startsAt));
}

export function formatEventTime(startsAt: string) {
  return new Intl.DateTimeFormat("en-US", {
    hour: "numeric",
    minute: "2-digit",
    timeZone: "America/Chicago",
  }).format(new Date(startsAt));
}

const chicagoDateTimeDate = new Intl.DateTimeFormat("en-US", {
  weekday: "short",
  month: "short",
  day: "numeric",
  year: "numeric",
  timeZone: "America/Chicago",
});

/**
 * An admin start time in Chicago, with the year: "Thu, May 21, 2026 / 9:00 PM".
 * Null when the value is not a time.
 */
export function formatChicagoDateTime(startsAt: string) {
  const instant = parseStartsAt(startsAt);
  if (!instant) return null;
  return `${chicagoDateTimeDate.format(instant)} / ${formatEventTime(instant.toISOString())}`;
}

export function formatVerifiedDate(lastVerifiedAt: string) {
  const dateOnlyMatch = lastVerifiedAt.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  const date = dateOnlyMatch
    ? new Date(
        Number(dateOnlyMatch[1]),
        Number(dateOnlyMatch[2]) - 1,
        Number(dateOnlyMatch[3]),
      )
    : new Date(lastVerifiedAt);

  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(date);
}

export function formatVerifiedTrustDate(lastVerifiedAt: string, now = new Date()) {
  const formatted = formatVerifiedDate(lastVerifiedAt);
  const year = Number(formatted.match(/, (\d{4})$/)?.[1]);
  if (year === now.getFullYear()) return formatted.replace(/, \d{4}$/, "");
  return formatted;
}

export function formatSignalCategory(category: VenueSignalCategory) {
  return category.replace("-", " ");
}

const siteNameByHost: Record<string, string> = {
  "ra.co": "Resident Advisor",
  "metrochicago.com": "Metro",
  "spybarchicago.com": "Spybar",
  "podlasiechicago.com": "Podlasie",
};

export function formatSourceDisplayName(title: string, sourceUrl = "") {
  const stripped = title.replace(/^review source:\s*/i, "").trim();
  const url = parseHttpUrl(stripped);
  if (url) return siteName(url);
  if (!stripped) return siteName(parseHttpUrl(sourceUrl));

  if (/resident advisor/i.test(stripped)) return "Resident Advisor";

  const shortened = stripped
    .replace(/\s+(listing|venue page|about page|artist page|calendar|page)$/i, "")
    .trim();
  const withoutKind =
    shortened && shortened.split(/\s+/).length > 1 ? shortened : stripped;
  const withoutCity = withoutKind.replace(/\s+chicago$/i, "").trim();
  const named = withoutCity || withoutKind;
  const chicagoName = named.match(/^(\S+)\s+chicago\b/i);
  return chicagoName?.[1] ?? named;
}

function siteName(url: URL | null) {
  if (!url) return "";
  const host = url.hostname.toLowerCase().replace(/^www\./, "");
  return siteNameByHost[host] ?? siteNameByHost[host.replace(/^[^.]+\./, "")] ?? host;
}

export type AdminRecordKind =
  | "venue"
  | "artist"
  | "event"
  | "artistLink"
  | "venueSignal"
  | "sourceOwner"
  | "sourceTarget"
  | "reviewItem";

export type AdminChangeAction =
  | "save"
  | "delete"
  | "enable"
  | "disable"
  | "approve"
  | "reject";

const adminRecordLabels: Record<AdminRecordKind, string> = {
  venue: "venue",
  artist: "artist",
  event: "event",
  artistLink: "artist link",
  venueSignal: "venue signal",
  sourceOwner: "source owner",
  sourceTarget: "source target",
  reviewItem: "review item",
};

const adminChangeVerbs: Record<AdminChangeAction, { doing: string; done: string }> = {
  save: { doing: "Saving", done: "saved" },
  delete: { doing: "Deleting", done: "deleted" },
  enable: { doing: "Enabling", done: "enabled" },
  disable: { doing: "Disabling", done: "disabled" },
  approve: { doing: "Approving", done: "approved" },
  reject: { doing: "Rejecting", done: "rejected" },
};

/** Status copy for an admin change: while it runs, when it lands, and when it fails. */
export function formatAdminChange(kind: AdminRecordKind, action: AdminChangeAction) {
  const label = adminRecordLabels[kind];
  const record = `${label.charAt(0).toUpperCase()}${label.slice(1)}`;
  const verb = adminChangeVerbs[action];
  return {
    pending: `${verb.doing} ${label}`,
    done: `${record} ${verb.done}`,
    failed: `${record} could not be ${verb.done}`,
  };
}

export type RefreshResultStatus =
  | "pending"
  | "running"
  | "succeeded"
  | "failed"
  | "partial"
  | "skipped";

const refreshResults: Record<RefreshResultStatus, { message: string; failed: boolean }> = {
  pending: { message: "Refresh started", failed: false },
  running: { message: "Refresh started", failed: false },
  succeeded: { message: "Refresh succeeded", failed: false },
  partial: {
    message: "Refresh partly succeeded. Some source targets failed.",
    failed: false,
  },
  skipped: { message: "Refresh skipped because another run is active", failed: false },
  failed: { message: "Refresh failed", failed: true },
};

export function formatRefreshResult(status: RefreshResultStatus) {
  return refreshResults[status];
}

const refreshRunStatusLabels: Record<RefreshResultStatus, string> = {
  pending: "Not started",
  running: "Running",
  succeeded: "Succeeded",
  partial: "Partly succeeded",
  failed: "Failed",
  skipped: "Skipped",
};

export function formatRefreshRunStatus(status: RefreshResultStatus) {
  return refreshRunStatusLabels[status];
}

/** When a refresh run finished, or how far it got, in Chicago time. */
export function formatRefreshRunTime(run: {
  startedAt: string | null;
  finishedAt: string | null;
}) {
  const finished = run.finishedAt ? formatChicagoDateTime(run.finishedAt) : null;
  if (finished) return `Finished ${finished}`;
  const started = run.startedAt ? formatChicagoDateTime(run.startedAt) : null;
  if (started) return `Started ${started}, not finished`;
  return "Not started yet";
}
