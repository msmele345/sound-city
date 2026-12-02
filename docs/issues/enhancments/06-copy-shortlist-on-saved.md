# 06: Copy shortlist action on Saved

**What to build:** Add a quiet **Copy shortlist** action on **Saved** (`/saved`) so listeners can copy their upcoming saved Chicago events as a clean, shareable plain-text schedule to paste into a group chat or notes app — delivering practical sharing with zero accounts or server storage. The control appears when at least one upcoming saved event with snapshot details exists, formats each line cleanly in Chicago time (`Day Mon D · H:MM PM — Event Title @ Venue (Source URL)`), writes to the clipboard, and announces the result in the polite live status region.

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

- [ ] A pure formatter converts an ordered list of upcoming saved event snapshots into a clean plain-text schedule formatted in `America/Chicago` time (omitting the parenthesized URL when a snapshot has no valid HTTP/HTTPS source URL).
- [ ] **Saved** (`/saved`) renders a quiet warehouse **Copy shortlist** button (using the shared button primitive with 36px pointer / 44px touch target) whenever there is at least one upcoming saved event snapshot; it is hidden when there are no upcoming saved events.
- [ ] Activating **Copy shortlist** copies the formatted shortlist via the browser Clipboard API and announces confirmation in the polite live status region (e.g., "Copied 3 saved events to clipboard").
- [ ] If clipboard access is unavailable or rejected, the action fails gracefully without throwing and announces a clear fallback message in the status region (e.g., "Could not copy shortlist to clipboard").
- [ ] Unit tests verify shortlist text formatting (chronological order, single vs. multiple events, Chicago timezone formatting, valid vs. missing URLs), and view tests verify button visibility, clipboard write call, success confirmation, and clipboard failure handling.
- [ ] Test, typecheck, lint, and production build pass, with desktop and phone visual checks.
