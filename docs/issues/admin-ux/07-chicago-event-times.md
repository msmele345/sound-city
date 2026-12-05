# 07: Chicago event times in lists and forms

**What to build:** Show and edit event times in Chicago time throughout Admin Catalog. Today the edit form drops the timezone from the stored UTC time, so a 9:00 PM Chicago show on May 21 appears as 2:00 AM on May 22. Saving then sends that time without a timezone. With this change, the list and forms agree, and saving without changing the time keeps the event at the same moment.

**Approved decision:** the form uses Chicago time and sends a UTC timestamp. `startsAt` is still a string, so the API contract does not change, but the value sent does.

**Spec:** [Admin UX Refresh](../../admin-ux-refresh-spec.md) (user story 18)

**Blocked by:** 01 (Promote shared warehouse primitives), 02 (Split Admin Catalog and extract the admin session)

**Status:** ready-for-agent

- [x] Each event row shows its start date and time in Chicago time, alongside its venue and artists.
- [x] Create and edit forms label the start time as Chicago time. Edit prefills the same Chicago date and time shown in the list.
- [x] Create and edit send `startsAt` as a UTC timestamp. For example, 9:00 PM Chicago on May 21, 2026 is sent as `2026-05-22T02:00:00.000Z`.
- [x] Saving an event without changing its start time keeps it at exactly the same moment, including any seconds the form cannot show.
- [x] Results are the same in any browser timezone. Both ISO timestamps and Postgres timestamp strings with an offset work.
- [x] Unit tests cover standard time, daylight saving time, and both clock changes. A time skipped in spring is rejected with a clear error. For a time repeated in fall, new or changed times use the first occurrence, while an unchanged time keeps its original moment.
- [x] Existing stored events are not changed or migrated.
- [x] Everything touched follows the design contract: 12px type floor, AA contrast on faint text, uppercase mono for labels and data only, 36px pointer / 44px touch targets, and press feedback under 200ms that is off under reduced motion.
- [x] Behavior is built test-first through what a maintainer can perceive or do (no class-name or DOM-nesting assertions). Admin API route tests are untouched; test, typecheck, lint, and production build pass.
- [ ] The PR includes before-and-after screenshots at 1024×768 and 375×812 and a summary of what was checked at each width.
