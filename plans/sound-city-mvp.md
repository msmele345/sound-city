# Plan: Sound-City MVP

> Source PRD: `plans/PRD.md`

## Architectural Decisions

- **App framework**: Next.js, React 19, TypeScript, and Tailwind.
- **Backend**: Next.js route handlers and server-side code deployed on Vercel.
- **Database**: Neon Postgres with Drizzle ORM.
- **Authentication**: None in v1.
- **Personalization**: Browser local storage for taste profile, saved events, dismissed events, and attended events.
- **Admin tooling**: Lightweight Admin CRUD screens are included in the initial MVP for curated catalog maintenance.
- **Primary city**: Chicago only in the UI, with city-aware schema and API design for future expansion.
- **Data source policy**: Real manually verified public data with source URLs and last verified timestamps.
- **Recommendation posture**: Discovery-first ranking that favors lesser-known events, venues, and artists while respecting user taste.

---

## Phase 1: Project Foundation

**User stories**: 19, 20, 21

### What to Build

Create the base Next.js app structure and visual system for Sound-City. The first screen should be an app dashboard, not a landing page. Establish the dark neon-flyer-wall direction with compact navigation, strong contrast, responsive layout primitives, and placeholder regions for recommendations, latest events, artist showcase, and venue discovery.

### Acceptance Criteria

- [x] A Next.js React 19 TypeScript app is created.
- [x] Tailwind is configured and used for styling.
- [x] The app has a dashboard-style first screen.
- [x] The visual direction is dark, vibrant, and poster-inspired without generic cyberpunk styling.
- [x] The layout works at mobile and desktop widths.
- [x] Basic build and typecheck scripts are available.

---

## Phase 2: Real Data Catalog

**User stories**: 10, 22, 25, 26

### What to Build

Add the persistent catalog foundation for cities, venues, artists, events, artist links, curated venue signals, and source provenance. Create the database schema, migration workflow, seed workflow, and read APIs needed for the rest of the app. Seed a focused launch dataset of real Chicago records from verified public sources and prepare the server-side catalog operations needed by Admin CRUD screens.

### Acceptance Criteria

- [x] Neon Postgres connection is configured for local and Vercel environments.
- [x] Drizzle schema and migrations are added.
- [x] Seed data includes Chicago events, venues, artists, listening links, and source metadata.
- [x] Real records include source URLs and last verified timestamps where applicable.
- [x] Next.js route handlers can return city-scoped events, venues, artists, and showcase data.
- [x] Server-side create, update, and delete operations are available for core catalog records.
- [x] A manual data refresh process is documented.

---

## Phase 3: Event Discovery Feed

**User stories**: 1, 9, 10, 20, 21

### What to Build

Build the latest events feed as a complete discovery path from database to API to UI. Users should be able to scan upcoming Chicago house and techno events, compare core details, and open public source links to verify or buy tickets.

### Acceptance Criteria

- [x] Upcoming Chicago events are loaded from the API.
- [x] Event cards show date, time, venue, neighborhood, artists, styles, and source information.
- [x] Events can be filtered or grouped by useful discovery dimensions such as date, style, or neighborhood.
- [x] Empty, loading, and error states are handled.
- [x] Event source links are visible and usable.
- [x] The feed remains readable on mobile and desktop.

---

## Phase 4: Local Taste Profile And Recommendations

**User stories**: 2, 3, 4, 5, 6, 7, 8

### What to Build

Build the core recommendation experience. Users can tune their taste profile, save events, dismiss events, and mark events as attended. The app uses those local signals to rank events with a discovery-first scoring model that surfaces underground or less obvious options.

### Acceptance Criteria

- [ ] Taste profile settings are stored locally in the browser.
- [ ] Users can set style, vibe, venue size, start time, and discovery-level preferences.
- [ ] Users can save, dismiss, and mark events as attended.
- [ ] Saved, dismissed, and attended states persist across page reloads.
- [ ] Recommended events update when preferences or actions change.
- [ ] Recommendations explain the main reason an event was suggested.
- [ ] Recommendation scoring has unit test coverage.

---

## Phase 4.5: Vercel Preview CI/CD Baseline

**User stories**: 20, 21, 25, 26

### What to Build

Set up Vercel preview continuous deployment now, before the remaining catalog
surfaces and Admin CRUD work. Feature branches and pull requests should produce
preview deployments that run the same verification commands used locally.

### Acceptance Criteria

- [x] The local checkout is linked to a Vercel project.
- [x] The Vercel project is connected to the GitHub repository.
- [x] Feature branches and pull requests create Vercel preview deployments.
- [x] Preview deployment builds run tests, typecheck, lint, and Next.js build.
- [x] Preview and production Neon environment variables are documented.
- [x] A first preview deployment URL is captured and validated.

---

## Phase 5: Artist Showcase And Venue Directory

**User stories**: 11, 12, 13, 14, 15, 16, 17, 18

### What to Build

Add the weekly artist showcase and venue directory. The artist showcase should highlight a different house or techno artist with context, listening links, and upcoming shows. The venue directory should help users understand Chicago spaces that host house and techno events, including upcoming events and curated scene signals.

### Acceptance Criteria

- [x] The weekly artist showcase loads from the API.
- [x] Showcase content includes artist context, listening links, and upcoming events when available.
- [x] Artist links open to curated external destinations.
- [x] The venue directory lists Chicago venues that host house and techno events.
- [x] Venue details include neighborhood, location context, upcoming events, and curated scene signals.
- [x] Venue and artist sections work in responsive layouts.

---

## Phase 6: Admin CRUD

**User stories**: 23, 24, 25, 26

### What to Build

Add lightweight Admin CRUD screens for maintaining the curated catalog. Admin screens should support city-aware management of venues, artists, events, artist links, venue signals, and source provenance. Because v1 has no authentication, these screens are intended for controlled maintainer use during MVP development and preview deployment, not public self-service contribution. Before any public production launch, Admin routes must sit behind a protection layer such as Vercel Deployment Protection, an app-level admin secret gate, or proper authentication.

### Acceptance Criteria

- [x] Admin navigation is available for catalog maintenance workflows.
- [x] Admin users can create, edit, and delete venues, artists, events, artist links, venue signals, and source metadata.
- [x] Forms validate required fields, relationships, source URLs, and last verified dates.
- [x] Admin lists support quick scanning and editing of Chicago launch data.
- [x] Mutations update Neon Postgres through typed Drizzle operations.
- [x] Destructive actions require confirmation.
- [x] Admin CRUD workflows have focused test coverage.

---

## Phase 7: Launch Polish And Deployment Readiness

**User stories**: 20, 21, 25, 26

### What to Build

Prepare the Next.js app for a Vercel preview deployment. Tighten visual polish, accessibility, responsive behavior, data refresh documentation, admin maintenance workflows, and verification scripts. Make sure the MVP is demoable as a working product with real Chicago data, local personalization, and maintainable curated records.

### Acceptance Criteria

- [x] Build, typecheck, and test commands pass.
- [x] Core flows are verified on mobile and desktop.
- [x] Keyboard navigation and accessible labels are checked for primary controls.
- [x] Loading, empty, and error states are polished.
- [x] Vercel deployment configuration is documented.
- [x] Environment variables required for Neon are documented.
- [x] Admin UI and Admin API routes are protected before any public production launch.
- [x] Manual data refresh instructions are complete enough for another maintainer to follow.
