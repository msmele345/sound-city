# 03: Time-window filter on Events (All / Tonight / Weekend / Next 7 days)

**What to build:** Add a compact, URL-backed time-window filter alongside the style filter on **Events** (`/events`) so listeners planning a night out can narrow the day-grouped feed to **All**, **Tonight**, **Weekend** (Friday through Sunday in Chicago time), or **Next 7 days**. The selected window is stored in the URL query string (`?when=tonight|weekend|week`, omitted for `all`) so filtered views survive reloads and can be shared, composes cleanly with the active `?style=` filter, and uses the shared warehouse segmented control without burying the feed on phones.

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

- [ ] **Events** (`/events`) renders a warehouse segmented control (radio group) with options **All**, **Tonight**, **Weekend**, and **Next 7 days**, sized to the 36px pointer / 44px touch target floor.
- [ ] Selecting a window updates the `?when=` query parameter without dropping an active `?style=` parameter; selecting **All** removes `?when=` from the URL. Invalid or unknown `?when=` values fall back cleanly to **All**.
- [ ] Date-window boundaries are evaluated strictly in `America/Chicago` time:
  - **Tonight** matches events occurring on the current Chicago calendar day.
  - **Weekend** matches upcoming events from Friday through Sunday of the current Chicago weekend (or the upcoming Fri–Sun if today is Monday–Thursday).
  - **Next 7 days** matches upcoming events from today through six days ahead in Chicago time.
- [ ] The time-window filter composes with the active style filter and preserves chronological day grouping (`Tonight`, `Tomorrow`, and formatted dates).
- [ ] When no events match the selected time window (or window + style combination), a clear empty state explains that nothing matches and offers a quick control to reset back to **All** upcoming events (or links to the next available date when **Tonight** is empty).
- [ ] Unit tests cover Chicago-timezone boundary cases (including late-night UTC spillover and Sun→Mon weekend rollover), and view tests verify URL synchronization, composition with `?style=`, and empty states.
- [ ] Test, typecheck, lint, and production build pass (including any Suspense boundary requirements), with desktop and phone visual verification.
