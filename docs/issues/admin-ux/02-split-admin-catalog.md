# 02: Split Admin Catalog and extract the admin session

**What to build:** Break the Admin Catalog monolith into focused modules so later tickets can change one part at a time. Extract an admin session hook (secret, storage, request headers, locked state), a catalog data hook (load and create/update/delete), and separate modules for each entity's create form and list. Maintainers see the same screen.

**Spec:** [Admin UX Refresh](../../admin-ux-refresh-spec.md) (prep work for Phase 1; no user stories)

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

- [x] The session hook keeps the existing session storage key and secret header, and has no catalog-specific code, so Source Targets can use it too.
- [x] The catalog data hook owns the snapshot, loading, and typed create/update/delete helpers. Rendering modules do not call the API directly.
- [x] Venues, Artists, Events, Artist Links, Venue Signals, and Source Provenance each have their own module.
- [x] Unlocking, creating, editing, deleting, validation errors, and reloading after a change all work as before.
- [x] This is a structural change only: existing component test assertions stay unchanged and green, and rendered output and request payloads do not change. Only imports and test file locations may move.
- [x] Admin API route tests are untouched; test, typecheck, lint, and production build pass.
