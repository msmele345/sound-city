# 02: Add-to-calendar (.ics) export on event rows and Saved

**What to build:** Give listeners a one-click **Add to calendar** action on upcoming event rows across **For You**, **Events**, and **Saved** so they can save a Chicago show straight into Apple Calendar, Google Calendar, or Outlook without needing an account or backend service. Activating the control generates a valid single-event `.ics` file client-side populated with the event title, Chicago start date/time (with a sensible default duration), venue name and neighborhood/address when available, and the verified event source link, triggers a browser download with a clean filename, and announces confirmation in the polite live status region.

**Blocked by:** None (can start immediately)

**Unblocks:** the 12-minute watch check in [light rig 06](../light-rig/06-final-checks-and-docs.md), which still has to confirm the Calendar button works while the For You light rig runs.

**Notes from the current code:**
- Event rows render through `EventRow` in four variants: `recommendation` and `feed` (For You and Events), `saved` (Saved), and `compact` (the short upcoming lists nested inside Venues and Artists entries). This ticket covers `recommendation`, `feed`, and upcoming `saved` rows. `compact` rows stay out of scope.
- Saved rows render from the stored snapshot (`snapshotFromEvent` in `use-personalization.ts`), which already holds `title`, `startsAt`, `venueName`, `neighborhood`, and a validated `sourceUrl`. The generator should accept that shape so Saved needs no catalog lookup.
- Confirmations go through `announce` from `useEventActions` (`event-actions.ts`), like Save, Dismiss and Attended.

**Status:** ready-for-agent

- [ ] A pure calendar-export generator produces RFC 5545–compliant `.ics` content (`VCALENDAR` / `VEVENT`) for an event, including properly escaped text fields, stable UID, UTC timestamps derived from the event's Chicago start time with a default duration (e.g., 3 hours), location (`Venue Name, Neighborhood`), and description/URL pointing to the event's verified source when valid.
- [ ] Upcoming `recommendation`, `feed`, and `saved` event rows (on **For You**, **Events**, and **Saved**) expose a quiet warehouse **Calendar** (or **Add to calendar**) button that meets the 36px pointer / 44px touch target floor and uses the shared button primitive. `compact` rows on Venues and Artists do not get it.
- [ ] Past saved rows and dismissed rows do not clutter the action bar with a calendar export action.
- [ ] Activating the button triggers a `.ics` file download with a sanitized filename derived from the event title and date, and announces confirmation in the polite live status region through a new `useEventActions` action (e.g., "Downloaded calendar invite for <event title>").
- [ ] Unit tests pin `.ics` generation (escaping commas/semicolons/newlines, timezone conversion, missing optional fields, and filename sanitization), and component tests verify button presence, accessible naming, download trigger, and polite status announcement.
- [ ] Test, typecheck, lint, and production build pass, with desktop and phone visual checks (`npm run screenshots:pr`) confirming the action row still wraps cleanly at 375px with four buttons (Save, Dismiss, Attended, Calendar).
