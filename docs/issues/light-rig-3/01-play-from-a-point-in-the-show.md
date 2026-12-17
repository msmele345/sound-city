# 01: Play from a point in the show

**What to build:** A dev-only way to start the show at any point in the 18-minute cycle and keep it running, so a developer or reviewer can watch a chosen stretch of the show live. Today `?rig-at=` only freezes a single frame, and the live look depends on the wall clock, so a slot like a tilt wave can't be watched on demand. Add `?rig-play=<seconds>` next to `?rig-at=`: the show starts that many seconds into the cycle and plays on from there. Production ignores it, as it ignores `?rig-at=`.

This is the prefactor for the rest of round three: every later ticket uses it to watch its change move.

**Reference:** the parked prototype on `proto/rig-idle-looks` (commit `48d42d1`) adds this as a clock offset next to `?rig-at=`.

**Spec:** [Light Rig 3](../../light-rig-3-spec.md), building on [Light Rig 2](../../light-rig-2-spec.md) (broadcast clock, `?rig-at=`)

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

- [ ] In dev, `/?rig-play=375` starts the show in Violet haze at bar 8 and keeps playing; the look and bar advance with real time and wrap at 1080 s back to Red room.
- [ ] In production, `?rig-play=` is ignored and the show follows the broadcast clock.
- [ ] `?rig-at=` behaves as before. If both are given, `?rig-at=` wins and the frame stays frozen.
- [ ] Reduce motion, Lights off, the hidden-tab pause and the phone scroll-away stop behave as without the parameter.
- [ ] `docs/screenshot-fixture.md` documents `?rig-play=` beside `?rig-at=`, with the formula for a look and bar (look n at bar b = n × 180 + b × 1.875).
- [ ] Behavior is built test-first through what a listener can perceive or do (no class-name or DOM-nesting assertions). Existing shell and view tests stay green; test, typecheck, lint, and production build pass.
