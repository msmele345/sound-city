"use client";

import {
  buildCalendarInvite,
  downloadIcsFile,
  type CalendarExportEvent,
} from "@/lib/calendar-export";
import type { EventSnapshot } from "@/lib/recommendations";

import { usePersonalizationData } from "./personalization-context";
import type { PersonalizationEvent } from "./use-personalization";

function place(event: PersonalizationEvent) {
  return `${event.title} at ${event.venue.name}`;
}

function toCalendarExportEvent(
  event: PersonalizationEvent | EventSnapshot,
): CalendarExportEvent {
  if ("venue" in event) {
    return {
      id: event.id,
      title: event.title,
      startsAt: event.startsAt,
      venueName: event.venue.name,
      neighborhood: event.venue.neighborhood,
      sourceUrl: event.source.url,
    };
  }
  return event;
}

export function useEventActions() {
  const {
    actions,
    toggleSaved,
    unsave,
    dismiss: dismissEvent,
    restore,
    toggleAttended,
    announce,
  } = usePersonalizationData();

  return {
    actions,
    removeSaved(id: string) {
      unsave(id);
      announce("Removed saved event");
    },
    save(event: PersonalizationEvent) {
      const willSave = !actions.savedEventIds.includes(event.id);
      toggleSaved(event);
      announce(willSave ? `Saved ${place(event)}` : `Removed ${place(event)}`);
    },
    dismiss(event: PersonalizationEvent) {
      const wasSaved = actions.savedEventIds.includes(event.id);
      dismissEvent(event.id);
      announce(`Dismissed ${place(event)}`, () => {
        restore(event.id);
        if (wasSaved) toggleSaved(event);
        announce(`Restored ${place(event)}`);
      });
    },
    restore(event: PersonalizationEvent) {
      restore(event.id);
      announce(`Restored ${place(event)}`);
    },
    attend(event: PersonalizationEvent) {
      const willAttend = !actions.attendedEventIds.includes(event.id);
      toggleAttended(event);
      announce(
        willAttend
          ? `Attended ${place(event)}`
          : `Removed attended ${place(event)}`,
      );
    },
    exportCalendar(event: PersonalizationEvent | EventSnapshot) {
      const title = event.title.trim() || "event";
      const invite = buildCalendarInvite(toCalendarExportEvent(event));
      if (!invite || !downloadIcsFile(invite.filename, invite.content)) {
        announce(`Could not download calendar invite for ${title}`);
        return false;
      }
      announce(`Downloaded calendar invite for ${title}`);
      return true;
    },
  };
}
