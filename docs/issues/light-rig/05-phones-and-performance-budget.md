# 05: Phones and performance budget

**What to build:** Keep the rig cheap. On phones it renders at a lower scale and stops once the stage scrolls away, so reading the feed costs no battery. On every screen it stays inside the spec's download and frame-time budgets, and the PR shows the measured numbers.

**Spec:** [Light Rig](../../light-rig-spec.md) (user story 11)

**Blocked by:** 04 (The moving show)

**Status:** ready-for-agent

- [ ] Below `lg`, the rig renders at a lower scale than the desktop's half resolution.
- [ ] Below `lg`, rendering stops once the fly space and the masthead have both left the viewport, which leaves a static floor. It resumes when either comes back, at the current broadcast time.
- [ ] At 375px there is no horizontal scrolling and there are no edge bars.
- [ ] The renderer's chunk in `next build` output is at most 12 kB gzipped, and the first-load JS for `/` and every other route excludes it.
- [ ] A Chrome performance trace at 1440×900 on an Apple M1–class machine shows at most 4 ms of GPU time and 1 ms of main-thread JS per frame. The PR reports the numbers.
- [ ] A trace at 375×812 shows the rig rendering at the top of the page and no rig frames while the feed is on screen.
- [ ] Everything touched follows the design contract and the rig invariants: 12px type floor, AA contrast on faint text, uppercase mono for labels and data only, 36px pointer / 44px touch targets, no rig color or glow on interface elements, and signal amber as the only interface accent.
- [ ] Behavior is built test-first through what a listener can perceive or do (no class-name or DOM-nesting assertions). Existing shell and view tests stay green; test, typecheck, lint, and production build pass.
- [ ] The PR includes before-and-after screenshots at 1024×768 and 375×812 and a summary of what was checked at each width.
