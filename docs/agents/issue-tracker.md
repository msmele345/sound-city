# Issue tracker: Markdown in this repo

Tickets and specs are markdown files under `docs/`, not GitHub issues.

- **Tickets:** `docs/issues/<track>/NN-slug.md`, such as
  `docs/issues/light-rig-3/06-the-dark-led-wall.md`. Numbers follow dependency
  order, and a letter (`02b`) marks a ticket added in between.
- **Specs:** `docs/<name>-spec.md`, such as `docs/light-rig-3-spec.md`. Older
  phase specs are in `plans/`.
- **GitHub issues:** only a few older ones, such as #18 and #31. Don't open new
  ones unless asked.

## Finding the ticket and spec behind a change

1. **From a branch:** `feat/<track>-<NN>-<slug>` is ticket `NN` in
   `docs/issues/<track>/`. Some branches leave the track out
   (`feat/06-the-dark-led-wall`); match those on the whole `NN-slug`.
2. **From a commit:** `feat: light rig 3 06 the dark LED wall (#110)` is ticket
   `06` in `docs/issues/light-rig-3/`. The `(#110)` is the pull request, not an
   issue. Its body links the ticket and the spec: `gh pr view 110`.
3. **From a ticket:** its `**Spec:**` line links the spec and names the user
   stories it covers. Some small tickets have no spec; the ticket is then the
   whole spec.

If none of these finds a ticket, ask.

## Ticket format

- `**What to build:**` the behavior, from the listener's or maintainer's side.
- `**Spec:**` a relative link to the spec.
- `**Blocked by:**` the tickets that must land first, or
  `None (can start immediately)`.
- `**Status:**` `ready-for-agent`, `in-review` or `done`. This line can lag
  behind, so trust the checkboxes and merged pull requests over it.
- A checkbox list of acceptance criteria. Tick a box only when it is met.

## When a skill says

- **"Publish to the issue tracker":** write one file per ticket to
  `docs/issues/<track>/`, blockers first, numbered from `01`, with status
  `ready-for-agent`. Write a spec to `docs/<name>-spec.md`. This replaces the
  `.scratch/` folder some skills default to.
- **"Fetch the ticket":** read the file, then the spec it links.
- **"Comment on the issue":** add it under a `## Comments` heading at the end of
  the ticket.
