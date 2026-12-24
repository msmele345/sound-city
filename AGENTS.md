## WHAT — Stack & Structure
- Project Name: Sound City
- Runtime: Node.js 22, npm 10.9.4 or higher
- CI/CD: Vercel for deployment

# Project Overview and Plan:
- `GLOSSARY.md`: the project's only glossary (catalog, styles and scene,
  personalization, refresh and review, interface, light rig). Use its terms in
  code, tests, issues and PRs, and skip the words it lists under _Avoid_.
  Never say bare "source": it is **provenance** (the page behind a published
  record, stored in the `sources` table and `sourceId`) or a **source target** (a
  URL that refresh checks). Older specs in `plans/` and `docs/` mix the two.
- `docs/agents/issue-tracker.md`: where tickets and specs live, and how to find
  the ones behind a branch or PR.
- `plans/` holds the PRDs (`plans/PRD.md`, `plans/PRD-v2.md`) and the phase plans
  and specs. `docs/` holds runbooks, design notes and issue drafts. Read
  them when a task touches product scope, a plan phase or that area.

## UI / Design language
The dashboard UI was redesigned (industrial-warehouse system) **after** the MVP
plan — it is not described in the plan. Before editing any UI code
(`src/components/`, `src/app/globals.css`, `src/app/layout.tsx`) or adding new
components, read docs/ux-redesign.md for the design invariants, the
"do-not-reintroduce" list, and optional next steps.

# Run Commands:
- npm run dev:screenshots # local UX screenshots only; see docs/screenshot-fixture.md
- npx vercel --yes # for deploying current branch to vercel preview


## Cadences to follow:
1. TDD on any new feature code or bug fixes
2. Red green refactor. Reference the /tdd skill and follow it
3. Always check off the tracer bullets from an issue or ticket that were completed in a session.



# Git Strategy and Instructions
- Create feature branches off of develop for each new feature or task. Name branches using the format `feat/short-description` (e.g., `feat/spotify-integration`).
- Git Strategy is Git Flow with the following branches:
    - `main` - production ready code
    - `develop` - latest development code, merged from feature branches
    - `feat/*` - individual feature branches created from develop, merged back into develop when complete
    - `release/*` - created from develop when preparing for a release, merged into main
- PRs should be used to merge feature branches into develop, and release branches into main. PRs should be reviewed and approved by me before merging.
- Use Squash and Merge for all PRs to keep a clean commit history.
- Commit messages should follow best practices and use the format: (feat:, chore:, fix:, docs:, refactor:) Examples:
    - `feat: add new widget for genre breakdown`
    - `chore: minor tasks like updating dependencies or fixing typos`
    - `fix: resolve bug in Spotify API integration`
    - `docs: update README with setup instructions`
    - `refactor: service layer redesign`