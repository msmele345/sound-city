# Spec: Admin UX Refresh — Shared Shell, Focused Views, Warehouse Parity

> Triage label when published to the issue tracker: `ready-for-agent`

## Problem Statement

The public Sound City dashboard was recently refactored and brought up to the evolved industrial-warehouse design system (shared layout, focused routes, touch-sized primitives, 12px type floor, AA contrast, loading skeletons, retryable errors, and interaction feedback). The admin surface was explicitly deferred and now lags behind in usability, visual consistency, and maintainability:

- **Everything competes on two massive scrolls.** The Admin Catalog screen keeps all five create forms (Venue, Artist, Event, Artist Link, Venue Signal — over 35 inputs) permanently expanded beside five stacked entity lists and a Source Provenance list. The Source Targets screen jams manual refresh triggers, owner creation, target creation, run history with raw logs, source health metrics, all five review lanes with inline draft editors, and targets grouped by owner onto a single screen.
- **No shared admin layout or real navigation.** Each admin screen renders its own oversized display masthead (requiring a pointer-events workaround so top links stay clickable) with plain underlined links instead of a sticky navigation bar that indicates the active route. There is no skip-to-content link, no focus management on route changes, and no main landmark rendered at all when the screen is locked behind the maintainer secret gate.
- **Readability and visual hierarchy break the warehouse design system.** Labels, buttons, metadata lines, health warnings, and evidence URLs render well below the 12px floor (down to ~9–10px). Uppercase monospace is used for prose, error details, run logs, and raw URLs. Run timestamps render as raw ISO strings instead of Chicago-timezone dates and times, and review evidence renders raw unlinked URLs instead of formatted source links.
- **Controls are undersized, default, and error-prone.** Admin screens define their own inline buttons (some ~24px tall, far below the 36px pointer / 44px touch target requirement), native dropdowns for small fixed option sets, and unstyled native checkboxes instead of reusing the shared warehouse primitives. Creating or editing events, artist links, or venue signals requires typing raw venue and artist slugs from memory even though the catalog already holds every valid venue and artist. Buttons do not disable or show pending state while a mutation or refresh run is in flight, making accidental double submissions and overlapping refresh conflicts easy to trigger.
- **Feedback, accessibility, and state handling are rough.** Routine status updates ("Loading...", "ready", "saved") announce inside an assertive alert region instead of a polite status region, interrupting assistive technology on every load and save. Status copy leaks internal identifiers and typos ("artistLink saved", "sourceTarget saved", "approveing review item", "Review item rejectd"). Several section landmarks reference nonexistent heading IDs, and section index markers are duplicated. Loading states show blank lists with a single status line instead of skeletons; failed initial loads offer no Retry action; empty catalog entity lists render blank space with no explanation.
- **Both admin screens are brittle monoliths.** Admin Catalog (~1,070 lines) and Source Targets (~1,600 lines) each live in a single client component and duplicate secret-gate handling, request helpers, headings, buttons, and form fields.

## Solution

Bring the admin surface into full parity with the evolved industrial-warehouse design system while keeping every existing catalog, source-management, refresh, and review-first workflow intact:

- **Introduce a shared Admin Shell** with a compact warehouse masthead, live operational counts, a sticky navigation bar marking the active route, a live pending-review count badge, a quiet link back to the public Sound City dashboard, a skip-to-content link, route-change heading focus, and a shared maintainer-secret gate that keeps the main landmark intact when locked.
- **Split admin work into three focused, linkable views** under the shared shell:
  - **Catalog** (`/admin`) — browse, filter, edit, and delete Chicago venues, artists, events, artist links, venue signals, and source provenance, with collapsed-by-default Create disclosures and catalog-aware venue/artist selectors so maintainers do not type slugs blind.
  - **Review Queue** (`/admin/review`) — run a manual refresh, inspect compact run outcomes and expandable run logs, monitor derived source health metrics, and process the five review lanes (new event, proposed update, possible duplicate, stale task, source health) with a URL-backed status filter, field-level diff selection, draft editing, and structured rejection.
  - **Sources** (`/admin/sources`) — manage source owners and source targets with collapsed-by-default Create disclosures, owner groupings, operational health warnings, enable/disable toggles, and edit forms.
- **Unify on the shared warehouse UI primitives and typography rules:** promote reusable primitives (button, chip, segmented control, section mark, loading skeletons, error-with-retry) for shared use across public and admin views, enforce the 12px type floor and AA contrast, reserve uppercase monospace for labels and data, format timestamps in Chicago time, display readable source names with clickable links, and meet 36px pointer / 44px touch targets with subtle under-200ms press feedback honoring reduced motion.
- **Upgrade feedback and safety:** separate polite status announcements from assertive error alerts, fix status copy to use plain human labels, show pending/disabled state during in-flight mutations and refresh runs, replace blocking browser confirm dialogs with accessible two-step inline delete confirmations, and provide loading skeletons, clear empty states, and per-region Retry controls.
- **Break apart both monoliths cleanly first**, with zero API or database schema changes, delivered in small, verifiable pull requests against `develop`.

## User Stories

### Shell, Navigation & Access
1. As a maintainer, I want a shared sticky navigation bar across all admin screens showing Catalog, Review Queue, and Sources, so that I can move between admin workflows without scrolling back to the top.
2. As a maintainer, I want the active admin route clearly highlighted and marked as the current page in the navigation bar, so that I always know which admin surface I am working in.
3. As a maintainer, I want to see the count of pending review items directly on the Review Queue navigation item, so that I notice new ingestion work even while editing catalog records or configuring sources.
4. As a maintainer, I want a compact admin masthead with live counts (catalog records, enabled sources, pending reviews) that hides counts while loading, so that the top of every admin view gives useful operational context without pushing workspace content down the screen.
5. As a maintainer, I want a quiet link in the admin shell back to the public Sound City dashboard, so that I can verify published changes without losing orientation.
6. As a keyboard or screen-reader user, I want a skip-to-content link targeting the main landmark and automatic focus movement to the view heading when changing admin routes, so that keyboard navigation matches the public app.
7. As a maintainer on a protected deployment, I want to enter the maintainer secret once in the shared admin shell and stay unlocked as I move across Catalog, Review Queue, and Sources during my session, so that I am not forced to re-authenticate on every route.
8. As a maintainer, I want the secret-unlock form rendered inside the main landmark with clear validation and error feedback, so that locked screens remain accessible and consistent with the rest of the UI.
9. As a maintainer, I want a quiet Lock / clear-session control in the admin footer when a secret is stored in the session, so that I can clear the maintainer secret on a shared machine without manually clearing browser storage.

### Admin Catalog (`/admin`)
10. As a maintainer, I want the Catalog lists (Venues, Artists, Events, Artist Links, Venue Signals, Source Provenance) immediately visible near the top of the page rather than buried beneath five open forms, so that I can scan and edit existing Chicago data right away.
11. As a maintainer, I want to filter or switch which catalog section I am viewing using a URL-backed segmented control (All, Venues, Artists, Events, Links, Signals, Sources), so that I can focus on one entity type and bookmark or reload that view.
12. As a maintainer, I want each entity type's Create form tucked behind a clear disclosure button (e.g., "New venue", "New artist", "New event", "New artist link", "New venue signal") that starts closed, so that forms only take up space when I am adding a record.
13. As a maintainer, I want creating a record to reset and collapse its Create form upon success (while preserving my form inputs if server validation fails), so that I get clear completion feedback without losing work on a typo.
14. As a maintainer creating or editing an event, artist link, or venue signal, I want to pick existing venues from a selector populated from the loaded catalog and pick existing artists from selectable chips or a picker instead of typing raw slugs from memory, so that relationship typos are prevented.
15. As a maintainer creating or editing an artist or event, I want style selection to support the known Chicago style taxonomy via toggle chips alongside any custom/extra styles, so that style tags stay normalized and consistent with public filters.
16. As a maintainer creating or editing an artist link or venue signal, I want to choose link kind and signal category with segmented controls (or accessible warehouse selectors sized for touch), so that small fixed option sets feel intentional and quick to tap.
17. As a maintainer, I want the "Showcase artist" option styled as a warehouse toggle chip while remaining a checkbox to assistive technology, so that it matches the public dashboard controls and touch targets.
18. As a maintainer, I want every event row in the catalog list to display its start date and time formatted in Chicago time alongside venue and artists, so that I can spot scheduling mistakes without parsing raw ISO strings.
19. As a maintainer, I want every catalog record's Source Provenance link to display a readable source name and formatted verification date and open safely in a new tab, so that I can audit sources quickly.
20. As a maintainer, I want each entity's Edit disclosure to expose its expanded state to assistive technology and have a comfortable hit target, so that opening and closing inline editors is effortless on desktop and phone.
21. As a maintainer, I want empty catalog sections to show a plain empty-state message explaining that no records exist yet, so that an empty section never looks broken.

### Review Queue & Refresh Runs (`/admin/review`)
22. As a maintainer, I want a dedicated Review Queue route that puts manual refresh, run outcomes, source health, and the five review lanes front and center without scrolling past source configuration forms, so that weekly review sessions are fast and focused.
23. As a maintainer, I want a "Run refresh" button that shows a pending state and disables itself while a refresh run is in progress, so that I cannot accidentally trigger overlapping runs.
24. As a maintainer, I want an overlapping-run conflict (409) to report the active run ID clearly in the error alert region, so that I know why a refresh was skipped.
25. As a maintainer, I want each recent refresh run to show its status, a Chicago-formatted timestamp, a source-level outcome summary ("2 of 3 sources succeeded"), and any failed target with its readable source name and compact error message in sentence-case sans, so that partial failures are immediately diagnosable.
26. As a maintainer, I want verbose run log lines tucked behind an expandable disclosure per run (closed by default, showing the log count), so that routine runs stay scannable while full diagnostics remain one click away.
27. As a maintainer, I want the Source Health summary (last coverage and approval rate, plus the invariant note that operational health does not mutate enablement, trust, or confidence) clearly presented as structured spec-sheet readouts, so that I can gauge pipeline health at a glance.
28. As a maintainer, I want to filter review items by status (`Pending`, `Approved`, `Rejected`, `All`) using a shared segmented control reflected in the URL query string, so that filtered review views survive reload and match the warehouse radio-group pattern.
29. As a maintainer, I want each of the five review lanes (`New event`, `Proposed update`, `Possible duplicate`, `Stale task`, `Source health`) to show how many items are shown and how many are pending, with clear empty-state copy when a lane has no matching items, so that queue progress is obvious.
30. As a maintainer, I want to expand any review item via a disclosure control that exposes its expanded state to inspect its normalized draft, field-level diffs, and clickable evidence links formatted as short site names, so that I can verify claims directly at the source before approving.
31. As a maintainer reviewing a proposed update, I want to toggle individual changed fields using warehouse toggle chips showing current vs. proposed values clearly, and see the "Accept selected" action reflect how many fields are selected and remain disabled when none are chosen, so that partial updates are safe and legible.
32. As a maintainer reviewing a pending item, I want to edit draft fields with readable labels and save the draft or "Approve with edits" using the current form values, with buttons showing pending state while saving, so that manual cleanup before publishing is smooth and dependable.
33. As a maintainer rejecting a review item, I want an inline rejection form requiring a reason and optional notes (using warehouse form fields and touch-sized Confirm/Cancel buttons), so that rejection feedback is quick to record without breaking page flow.
34. As a maintainer inspecting approved or rejected history, I want reviewed timestamps formatted cleanly, rejection reasons in readable body text, and published entity IDs in monospace data text, so that audit history is effortless to read.

### Source Owners & Targets (`/admin/sources`)
35. As a maintainer, I want a dedicated Sources route focused on managing source owners and their configured targets without competing with review lanes and run logs, so that source administration stays uncluttered.
36. As a maintainer, I want the "Create source owner" and "Create source target" forms behind collapsed-by-default disclosures (with the "Create source target" disclosure explaining that an owner must exist first when there are no owners), so that the owner-grouped target directory is immediately visible.
37. As a maintainer creating or editing a source target, I want Trust level (`primary`, `supporting`, `experimental`), Refresh cadence (`manual`, `daily`), and Health status (`healthy`, `degraded`, `failing`, `disabled`) presented as segmented controls, while Parser strategy and Source type use readable labels and respect the non-production gate on `dev-static`, so that target configuration is fast and mistake-resistant.
38. As a maintainer, I want the "Enabled" flag on source targets styled as a warehouse toggle chip on create and a clearly labeled Enable/Disable action button on each target row (showing pending state during toggle), so that toggling source participation is obvious and touch-friendly.
39. As a maintainer, I want each target row to show its source URL as a clickable external link (formatted cleanly with the full URL accessible on inspection), its parser strategy, trust level, cadence, health status, enabled state, and failure/rejection/duplicate counts in readable spec-sheet layout, so that I can audit target health at a glance.
40. As a maintainer, I want operational health warnings (e.g., consecutive source failures) to render as a clear, high-contrast status callout with AA legibility and sentence-case copy, so that failing sources stand out without introducing a second accent color.

### Safety, Feedback, States, Readability & Motion
41. As a maintainer deleting a catalog record, source owner, or source target, I want an accessible two-step inline confirmation ("Delete" → "Confirm delete" + "Cancel") instead of a blocking browser `window.confirm` alert, so that destructive actions are keyboard-friendly, consistent across devices, and hard to trigger by mistake.
42. As a maintainer, I want routine completions announced in a single polite live status region using plain human phrasing (e.g., "Venue saved", "Artist link deleted", "Review item approved", "Review item rejected", "Refresh succeeded"), and actual failures announced in an assertive alert region, so that assistive technology is informed without being interrupted on every routine action.
43. As a maintainer, I want loading states on Catalog, Review Queue, and Sources to render geometry-matched skeleton rows with a screen-reader loading status, so that page structure settles predictably while data loads.
44. As a maintainer, I want failed initial loads (other than 401 secret-required responses) to render a clear error region with a `Retry` button that re-runs only the failed fetch, so that transient failures recover without a full browser reload.
45. As a maintainer, I want every admin text element to meet the 12px floor (`label` 12px, `meta` 13px, `body` 16px), faint text to meet WCAG AA contrast (at least 4.5:1), and uppercase monospace restricted to labels and data while prose, bios, notes, and error details use sentence-case sans, so that extended admin sessions are comfortable to read.
46. As a maintainer on desktop or phone, I want every admin button, chip, segmented option, and disclosure control to have at least a 36px pointer target and 44px touch target, with subtle under-200ms press feedback that disables under reduced motion, so that admin tools work reliably on phones as well as laptops.

## Implementation Decisions

### Design Language & Shared Primitives
- The industrial-warehouse design contract applies uniformly to admin views: cold-tinted concrete neutrals, single sodium-vapor amber signal color, `Anton` / `Archivo` / `IBM Plex Mono`, 12px type floor, AA contrast on faint text, square corners, structural rules instead of cards, no shadows or glow, desktop-first layout adapted cleanly to single-column phones, and `<200ms` transform/opacity interaction feedback honoring `prefers-reduced-motion`.
- Promote the existing public warehouse UI primitives (button, chip, segmented control, section mark, loading rows, load error, motion helper, and formatting helpers) into a shared UI primitive layer consumed by both public and admin views, rather than duplicating styling or primitives across admin components.
- Extend the shared formatting module with Chicago-timezone admin date-time formatting and human-readable entity/action/status labels (reusing the existing source display-name and verified-date formatters).
- Add a small set of shared admin form primitives built on the warehouse tokens and hit-target floor: text/number/date/datetime input field, textarea field, styled select field (for longer dynamic lists like source owner or venue), source provenance fieldset, disclosure panel, and two-step inline destructive confirmation control.
- Update the UX redesign design contract document once the admin refresh lands so it records the shared primitive layer, the three admin routes, and the admin accessibility invariants.

### Route Structure & Shared Admin Shell
- Introduce a shared admin layout wrapping three routes:
  - **Catalog** (`/admin`)
  - **Review Queue** (`/admin/review`)
  - **Sources** (`/admin/sources`)
- The shared admin shell owns:
  - Skip-to-content link targeting `<main id="content">` and heading focus management on admin route transitions.
  - Compact admin masthead ("Sound City / Admin") with live operational readout counts (hidden while loading) and a quiet link back to `/`.
  - Sticky primary admin navigation bar (`Catalog`, `Review Queue` with live pending count, `Sources`) marking the current route via `aria-current="page"`.
  - Maintainer secret session context (preserving the existing session storage key and secret header contract) plus a quiet session-clear ("Lock") control in the admin footer when a secret is present.
  - When any admin fetch returns `401`, render the unlock form inside `<main id="content">` so the landmark contract holds while locked, and automatically re-fetch once unlocked.
  - Dual feedback regions: a single polite live status region for routine confirmations and progress messages, plus an assertive alert region reserved for errors and 401/409 failures.
- Keep the existing server-side gate for the `dev-static` parser strategy (`VERCEL_ENV !== "production"`) passed down into the Sources view so production never exposes the fixture parser.

### Module Decomposition & Data Hooks
- Replace the two monolithic admin client components with focused modules grouped by domain:
  - **Admin session/auth hook and context:** owns secret state, session persistence, header generation, locked state, and polite/assertive status announcements.
  - **Admin catalog data hook:** owns loading/ready/error states, retry, catalog snapshot fetching, and typed create/update/delete mutation helpers with in-flight pending state tracking.
  - **Admin refresh & sources data hook:** owns separate loading/ready/error states and per-endpoint retry for source owners/targets and refresh runs/review items, plus typed mutation helpers for owners, targets, manual refresh trigger, review approve/reject, and draft updates with pending-state tracking.
  - **Catalog view modules:** entity filter bar (URL-backed query param wrapped in a Suspense boundary for production builds), collapsible Create disclosures per entity, and focused list/editor sections for Venues, Artists, Events, Artist Links, Venue Signals, and Source Provenance.
  - **Review Queue view modules:** manual refresh control bar, recent refresh run history with target-outcome summaries and collapsible run logs, source health readout, URL-backed review status filter (wrapped in a Suspense boundary), and review lane panels with expandable draft editor, field-diff chips, evidence links, and inline reject form.
  - **Sources view modules:** collapsible Create Source Owner and Create Source Target disclosures and the Targets by Owner directory with operational health warnings, enable/disable actions, and target edit disclosures.

### Specific UX & Interaction Decisions
- **Catalog relationship selectors:** Event, Artist Link, and Venue Signal forms populate venue options from the loaded catalog's venues and artist options from the loaded catalog's artists (with a clean fallback if no venues/artists exist yet), eliminating blind slug entry while still sending the exact same slug payload shapes to the API.
- **Destructive action safety:** All Delete actions (catalog entities, source owners, source targets) use a two-step inline confirmation control (`Delete` → `Confirm delete` + `Cancel`) with keyboard focus kept in place, removing reliance on `window.confirm`.
- **In-flight states:** Submit buttons, Enable/Disable buttons, Approve/Reject/Save-draft buttons, and `Run refresh` track pending state and disable while their request is active to prevent duplicate writes and accidental 409 refresh overlaps.
- **No backend or schema changes:** All four existing admin API contracts (catalog, source targets, refresh runs, review items) and their request/response payloads, status codes (`401`, `409`, `400`, `201`), and persistence behavior remain completely unchanged.
- **Landmark hygiene:** Every section with `aria-labelledby` points to a real heading ID rendered inside that section; section index markers are unique and ordered per view.

### Phased Delivery
Work lands as small, sequential pull requests from `feat/` branches off `develop` (squash-merged), each keeping tests, typecheck, lint, and build green:
1. **Phase 1 — Extract shared warehouse primitives and split admin monoliths (no behavior change):** Promote shared UI primitives, extract admin hooks/types/subcomponents while keeping existing admin component tests green as the safety net.
2. **Phase 2 — Shared Admin Shell, 3 routes, navigation & secret gate:** Add the admin layout/shell, sticky nav with active state and pending badge, `/admin/review` route, skip link, route focus management, locked-state `<main>` landmark, and polite status vs. error alert regions.
3. **Phase 3 — Admin Catalog UX refresh:** Collapsible Create disclosures, URL-backed entity filter, catalog-aware venue/artist/style controls, segmented controls for fixed enums, inline delete confirmation, Chicago-formatted event dates, and `SourceTrustLine` provenance links.
4. **Phase 4 — Review Queue & Sources UX refresh:** Dedicated Review Queue layout with pending-aware `Run refresh`, collapsible run logs, URL-backed review status segmented control, chip-based field diffs, formatted evidence links, fixed status copy, and Sources view with collapsible Create disclosures, segmented config controls, and AA health warnings.
5. **Phase 5 — Readability, states, motion, polish & docs:** Enforce 12px floor and 36px/44px touch targets everywhere, replace loading text with `LoadingRows` skeletons, add `LoadError` + `Retry` and empty states, apply `<200ms` interaction motion, browser-verify desktop and phone widths, and update the UX redesign contract doc.

## Testing Decisions

- **What makes a good test:** Tests exercise only what a maintainer can perceive or do — ARIA roles, accessible names, visible text, link targets, `aria-current`, `aria-expanded`, `aria-pressed`, disabled pending states, polite `status` vs. error `alert` announcements, session-stored secret behavior, and request payloads sent to the API boundary. Tests do **not** assert CSS class names (retiring existing `.pointer-events-none` and `.truncate` class assertions as those views are refactored), DOM nesting, or component internals.
- **TDD cadence:** Every behavior change follows the repo's red-green-refactor cadence (failing test → minimal change → refactor). Phase 1 pure structural extraction changes no existing assertions.
- **Primary seam (highest seam — existing):** View and shell component integration tests using Testing Library + `user-event` with mocked `global.fetch` and the existing Next navigation test stub. Prior art: existing Admin Catalog tests, Admin Source Targets tests, and Public Dashboard shell/view tests.
  - Modules tested at this seam: `AdminShell` (sticky nav, current route, pending review badge, skip link, route heading focus, shared secret unlock/lock flow, polite status vs. error alert), `AdminCatalog` (entity filter URL sync, collapsible create forms, venue/artist/style controls, edit, inline delete confirmation, validation errors, loading skeletons, Retry, empty states), `AdminReviewQueue` (manual refresh pending/409 overlap, target outcomes, collapsible run logs, source health metrics, URL-backed status filter, review lane approve/accept-selected/edit/approve-with-edits/reject workflows, loading/Retry), and `AdminSources` (owner-required empty state, collapsible create owner/target forms, `dev-static` production gate, enable/disable toggle, edit, inline delete confirmation, derived health warnings, loading/Retry).
- **Secondary seam (minimal unit tests — existing):** Shared formatting helpers tested directly for Chicago-timezone admin timestamps, readable entity/action status labels, and source display-name formatting.
- **Unchanged server seam:** Existing admin API route tests remain untouched and green, verifying zero API regressions.
- **Browser visual verification seam:** Because jsdom cannot verify layout, contrast, touch target dimensions, or CSS motion, visual commits are verified in a real browser at desktop (`1024×768`) and phone (`375×812`) widths with before-and-after screenshots attached to each pull request and a summary of checks performed at each width.
- **Verification gate per PR:** Every PR runs `npm test`, `npm run typecheck`, `npm run lint`, and `npm run build` (with empty `DATABASE_URL` where appropriate), and receives a Vercel preview deployment.

## Out of Scope

- Admin API route, request/response contract, or database schema changes.
- Replacing the `ADMIN_SECRET` gate with multi-user accounts, OAuth, or RBAC.
- Changes to refresh parser logic, matching/deduplication heuristics, confidence scoring, or Vercel Cron scheduling.
- Bulk multi-select approve/reject or batch catalog editing.
- Changing slugs in place (slugs remain create-time identifiers).
- Automated visual regression or Playwright E2E infrastructure.
- Introducing new brand colors, new typefaces, or deviating from the industrial-warehouse design system.
- Public dashboard changes (already completed in issue `#31`).

## Further Notes

- Pull the latest `origin/develop` (including PR `#40`, Phase 6 of `#31`) before starting Phase 1 so the shared warehouse primitives (`Button`, `Chip`, `SegmentedControl`, `LoadingRows`, `LoadError`, `motion`) and updated design contract are the baseline.
- Keep `DATABASE_URL` unset during local visual checks unless intentionally inspecting a local database; never point dev/screenshot runs at production Neon.
- Any existing bookmarks or links to `/admin` and `/admin/sources` continue to work; `/admin/review` is additive, and `/admin/sources` links directly to Review Queue via the shared sticky nav.
- After Phase 5 merges, consider updating the Admin CRUD guide to reflect the three-route layout, collapsible create disclosures, and inline delete confirmation.
