# 03: Split Source Targets into Review and Sources modules

**What to build:** Break the Source Targets monolith along the line where it will become two routes. Refresh runs, Source Health, and review lanes go on one side; source owners and targets go on the other. Both sides use the shared admin session and stay on the same screen for now.

**Spec:** [Admin UX Refresh](../../admin-ux-refresh-spec.md) (prep work for Phase 1; no user stories)

**Blocked by:** 02 (Split Admin Catalog and extract the admin session)

**Status:** ready-for-agent

- [ ] The screen uses the shared session hook from ticket 02, with no second copy of the secret or header logic.
- [ ] A data hook owns sources (owners, targets, health) and refresh data (runs, logs, outcomes, review items), with typed helpers for every existing action. Each dataset has its own read helper, so later tickets can load and retry them separately.
- [ ] Review modules and Sources modules can be rendered independently, given their data and actions.
- [ ] The non-production gate on `dev-static` still works, including when an existing target already uses that parser.
- [ ] Refresh, 409 conflicts, approve, accept selected, approve with edits, reject, draft saving, and owner/target changes all work as before.
- [ ] This is a structural change only: existing component test assertions stay unchanged and green, and rendered output and request payloads do not change. Only imports and test file locations may move.
- [ ] Admin API route tests are untouched; test, typecheck, lint, and production build pass.
