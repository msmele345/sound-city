# 07: Resolve pre-existing refresh test lint warnings

**What to build:** Eliminate the 10 pre-existing ESLint warnings in the refresh test suite so the repository's lint check runs completely clean with zero errors and zero warnings, keeping future PR verification noise-free without weakening lint rules or changing test behavior.

**Blocked by:** None (can start immediately)

**Status:** done (shipped in #84, `chore: implement-slice retro fixes`, which removed the 10 unused-vars warnings and added `--max-warnings 0` to `npm run lint`)

- [x] Running `npm run lint` exits cleanly with **0 errors and 0 warnings** across the entire repository.
- [x] Fixes address the underlying warning causes cleanly in the refresh tests rather than disabling ESLint rules globally or weakening lint configuration.
- [x] All existing refresh tests continue to exercise the same behavior and assertions with no skipped or weakened test cases.
- [x] Full verification (`npm test`, `npm run typecheck`, `npm run lint`, and `npm run build`) passes cleanly.
