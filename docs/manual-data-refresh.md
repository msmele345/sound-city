# Manual Data Refresh

Sound City v1 uses manually verified public data. Automated scraping and scheduled ingestion are out of scope, so catalog refreshes should be small, reviewable edits.

## Environment

Create `.env.local` for local Neon work:

```bash
DATABASE_URL="postgres://..."
ADMIN_SECRET="local-maintainer-secret"
```

Use the same variables in Vercel project settings for preview and production
deployments. `ADMIN_SECRET` protects `/admin`, `/admin/review`,
`/admin/sources`, and the `/api/admin/*` routes (`/api/admin/catalog`,
`/api/admin/source-targets`, `/api/admin/refresh-runs`,
`/api/admin/review-items`) when configured. Local development may omit it, but
deployed maintainer environments should set it.

## Refresh Options

Use the Admin UI for ordinary event, venue, artist, artist link, venue signal,
and source maintenance. Edit `src/server/catalog/launch-data.ts` only when the
seed baseline itself needs to change and should be reviewed in git.

## Admin UI Refresh Steps

1. Open `/admin` in the protected preview or local app (use the sticky admin nav
   to switch between **Catalog** at `/admin`, **Review Queue** at
   `/admin/review`, and **Sources** at `/admin/sources`).
2. Enter the maintainer secret once in the shared unlock form if it appears; it
   remains unlocked across all three admin routes for the browser session.
3. On `/admin`, review **Catalog Lists** (or filter by section via `?section=`)
   for stale event dates (displayed in Chicago time), broken provenance links,
   missing artist links, and venue signals that no longer match public pages.
4. Create records from the collapsed disclosures under **Create Records** or
   edit existing records via each row's `Edit` disclosure. Pick venues and
   artists from the catalog selectors, enter event start times in Chicago time,
   and keep `citySlug` values pointed at `chicago` for v1 launch data.
5. Use official venue, ticketing, artist, Bandcamp, SoundCloud, YouTube, or
   Resident Advisor pages as provenance URLs.
6. Set `Source title`, `Source URL`, and `Last verified` on every record. Use
   the date the maintainer personally checked the provenance page.
7. Delete stale demo events using the two-step inline confirmation (`Delete` ->
   `Confirm delete`) only after confirming they are no longer useful for
   launch validation.
8. For pipeline-backed updates, use **Review Queue** (`/admin/review`) to trigger
   a manual refresh and approve or reject review items, and **Sources**
   (`/admin/sources`) to configure source owners and source targets.
9. Open `/api/catalog/events?city=chicago`,
   `/api/catalog/venues?city=chicago`,
   `/api/catalog/artists?city=chicago`, and
   `/api/catalog/showcase?city=chicago` in the same preview to confirm the
   public catalog reflects the refresh.

## Seed Refresh Steps

1. Review public event calendars and venue pages for Chicago house and techno records.
2. Add or update records in `src/server/catalog/launch-data.ts`.
3. Include the public `source.url`, `source.title`, and `source.lastVerifiedAt` date for every real event, venue, artist, artist link, and venue signal.
4. Run `npm test` and `npm run typecheck`.
5. Run `npm run db:migrate` against the target Neon branch when schema changes exist.
6. Run `npm run db:seed` to insert launch data into the target database.
7. Open `/api/catalog/events?city=chicago`, `/api/catalog/venues?city=chicago`, `/api/catalog/artists?city=chicago`, and `/api/catalog/showcase?city=chicago` in the deployed preview.

## Source Rules

- Prefer official venue, ticketing, artist, or Resident Advisor listings.
- Do not add unsourced social rumors or unverified location details.
- Use ISO dates for `lastVerifiedAt`.
- Remove or archive stale event records after they are no longer useful for demo data.

## Verification

Before considering a refresh ready for review, run:

```bash
npm test
npm run lint
npm run build
npm run typecheck
```

Then verify the dashboard at desktop and mobile widths. Check that Recommended
Tonight, Latest Events, Artist Showcase, and Venue Signals still render without
overlap, that keyboard focus reaches primary navigation and action buttons, and
that source links open the intended public records.
