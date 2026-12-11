# Vercel Preview CD

Sound City uses Vercel preview deployments to validate feature branches and pull
requests before they merge into `develop`.

## Deployment Model

- `main` is the production branch.
- `develop` is the integration branch.
- `feature/*` branches should open pull requests into `develop`.
- Vercel should create preview deployments for non-production branches and pull
  requests.
- Production deployments should only come from `main`.

## Project Link

The local checkout is linked to the Vercel project through `.vercel/project.json`.
That local link allows CLI deployments, but continuous deployment depends on the
Vercel project being connected to the GitHub repository:

```text
git@github.com:msmele345/sound-city.git
```

Confirm this in Vercel:

1. Open the Sound City project in Vercel.
2. Go to Project Settings -> Git.
3. Confirm the Git repository is connected to `msmele345/sound-city`.
4. Confirm the production branch is `main`.
5. Confirm preview deployments are enabled for pull requests and non-production
   branches.

## Build Validation

Checks run in GitHub Actions (`.github/workflows/ci.yml`) on every pull request
and on pushes to `develop` and `main`. Four jobs run in parallel:

- **Unit tests**: `npm test`
- **Lint**: `npm run lint`
- **Typecheck**: `npx next typegen && npm run typecheck`
- **Build and e2e**: `npm run build`, then `npm run test:e2e` (Playwright,
  Chromium) against `next start` with no database

Run the e2e suite locally with:

```bash
npm run build && npm run test:e2e
```

The suite starts its own server on port 3100 with an empty `DATABASE_URL`, so
it never touches Neon.

`vercel.json` keeps Vercel fast:

- Preview deployments run only `npm run build`. The GitHub Actions checks
  are the merge gate.
- Production deployments also run lint, typecheck, and unit tests after the
  build, so a merge with failing checks cannot reach production.
- `ignoreCommand` skips a deployment when nothing outside `docs/`, `plans/`,
  and Markdown files changed since the last deployment of that branch. If
  Vercel has no previous deployment SHA for the branch, it builds.

Vercel runs custom build commands in a production deployment environment, so the
test step explicitly sets `NODE_ENV=test`. React Testing Library needs React's
test environment support for `act`, while `next build` should continue to run in
production mode.

## Environment Variables

Set the following Vercel environment variable for preview and production:

```text
DATABASE_URL
ADMIN_SECRET
```

`DATABASE_URL` should point at the Neon Postgres database used by the deployed
environment. If it is missing, the app falls back to the seed-backed in-memory
catalog store, which is useful locally but should not be the deployed preview
baseline.

`ADMIN_SECRET` should be a high-entropy maintainer secret. When it is present,
`/admin`, `/admin/review`, and `/admin/sources` unlock only after the
maintainer enters the secret in the shared unlock form, and `/api/admin/*`
(`/api/admin/catalog`, `/api/admin/source-targets`, `/api/admin/refresh-runs`,
`/api/admin/review-items`) requires the `x-sound-city-admin-secret` header or a
Bearer token with the same value. Keep Vercel Deployment Protection enabled for
previews as an outer protection layer.

## Preview Validation

After a feature branch is pushed or a pull request is opened:

1. Open the Vercel preview URL from the pull request or Vercel dashboard.
2. Check the dashboard first screen at desktop width, then at a mobile width
   around 390 px.
3. Check `/api/catalog/events?city=chicago`.
4. Check `/api/catalog/venues?city=chicago`.
5. Check `/api/catalog/artists?city=chicago`.
6. Check `/api/catalog/showcase?city=chicago`.
7. Confirm event data comes from Neon, not the local seed fallback.
8. Open `/admin`, confirm the shared secret gate appears inside `<main>`,
   unlock with `ADMIN_SECRET`, verify Catalog lists load, navigate to
   `/admin/review` and `/admin/sources` without re-entering the secret, and
   verify the footer `Lock` control clears the session.

## Responsive And Accessibility QA

For desktop and mobile widths:

1. Confirm the first viewport shows Sound City, primary navigation,
   Recommended Tonight, Latest Events, Artist Showcase, and Venue Signals
   without text overlap.
2. Use only the keyboard to tab through primary navigation, taste controls,
   event filters, recommendation actions, provenance links, and across `/admin`,
   `/admin/review`, and `/admin/sources` (skip link, route heading focus,
   unlock/Lock, disclosures, pickers). Focus rings should be visible and labels
   should announce the control purpose.
3. Confirm loading skeletons, empty states, and `Retry` error states remain
   legible for the event feed, recommendation queue, artist showcase, venue
   directory, and all three Admin views.
4. Confirm destructive Admin actions use the two-step inline confirmation
   (`Delete` -> `Confirm delete` + `Cancel`) before the delete request is sent.

## First Validated Preview

The first captured preview deployment is:

```text
https://sound-city-n1worcnm0-mitchmele-5636s-projects.vercel.app
```

Validation date: 2026-05-30

Vercel inspection:

- Deployment ID: `dpl_8mWgTXZVMzRnrocRcJghD4AeZjEo`
- Target: `preview`
- Status: `READY`
- Created: 2026-05-29 16:01:45 CDT
- Build command: `NODE_ENV=test npm test && npm run lint && npm run build && npm run typecheck`
- Deployment Protection: enabled. Direct unauthenticated `curl` returns `HTTP/2 401`; use `npx vercel curl` for maintainer validation.

Validated through `npx vercel curl`:

- `/` renders the Sound City dashboard HTML with `Sound City`, `Recommended Tonight`, `Latest Events`, `Artist Showcase`, and `Venue Signals`.
- `/api/catalog/events?city=chicago` returns the Chicago catalog and events including `Family Matters feat. Posthuman`, `Lemtom at Spybar`, and `Jeremy Olander Open-to-Close`.
- `/api/catalog/venues?city=chicago` returns `smartbar`, `Spybar`, and `Podlasie Club`.
- `/api/catalog/artists?city=chicago` returns `Posthuman`, `Lemtom`, and `Jeremy Olander`.
- `/api/catalog/showcase?city=chicago` returns `Posthuman` as the showcase artist.
