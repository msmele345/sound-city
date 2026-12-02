# 01: Promote shared warehouse primitives

**What to build:** Make the existing public UI building blocks available to both public and admin views, so later admin tickets reuse them instead of copying them. This covers the button, chip, segmented control, section mark, loading rows, load error, source trust line, motion helper, and formatting helpers. Nothing changes for listeners or maintainers.

**Spec:** [Admin UX Refresh](../../admin-ux-refresh-spec.md) (prep work for Phase 1; no user stories)

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

- [ ] Every primitive listed above lives in one shared UI layer, and public views use it from there. No duplicate copies or leftover re-exports remain.
- [ ] The shared layer does not depend on public dashboard views, contexts, or hooks. Any types it needs move with it.
- [ ] The known Chicago style list can be used without loading public personalization code, and public taste controls still use that same list.
- [ ] All public views look and behave the same.
- [ ] This is a structural change only: existing component test assertions stay unchanged and green, and rendered output and request payloads do not change. Only imports and test file locations may move.
- [ ] Admin API route tests are untouched; test, typecheck, lint, and production build pass.
