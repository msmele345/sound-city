# 01: Still rig on For You

**What to build:** Give the For You view a still, lit room behind the interface. A new fly space above the large masthead gives the rig room to hang. The broadcast program picks the current look from wall-clock time, and a CSS still paints it in the fly space and the gutters only, so nothing behind the content column changes. The room starts dark and the light fades up on arrival. This is the first visible slice of the rig, and it records the sanctioned exception in the design contract. The Lights button, the WebGL renderer, and motion come in later tickets.

**Spec:** [Light Rig](../../light-rig-spec.md) (user stories 2, 4, 8, 13, 15)

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

- [ ] On `/`, a fly space sits above the large masthead: `min(30vh, 260px)` at `lg` and up, `min(22vh, 180px)` below. It is hidden from assistive technology and present on first paint, so hydration never shifts the layout.
- [ ] The rig layer covers the viewport behind the interface and stays fixed while the page scrolls. It is hidden from assistive technology, takes no pointer events or tab stops, and sits under the concrete grain and the content. Every control on For You still clicks, taps, and shows its focus ring.
- [ ] The four looks (Red room, Violet haze, Split, Cold) exist as OKLCH data with the spec's starting values. A test proves no look color has a hue from 39° to 89° at chroma 0.03 or more.
- [ ] The broadcast program picks the look from wall-clock time. Each look owns a 3-minute window in a 12-minute cycle, and the same time always gives the same look. Tests cover the window boundaries and the wrap to the start of the cycle.
- [ ] The still paints the current look in the fly space and the gutters only. Nothing behind the content column changes, so every token keeps today's contrast.
- [ ] The first paint is the dark room. The rig then fades up over 2.4 s (ease-out, never dipping back down), or appears in one step under reduce motion.
- [ ] In non-production builds, `?rig-at=<seconds>` pins program time, so `?rig-at=200` shows Violet haze. Production builds ignore it.
- [ ] Events, Artists, Venues, and Saved render no rig and no fly space, and leaving `/` unmounts them.
- [ ] A lint rule stops interface code from importing rig color data or rig color math. Rig colors are not theme tokens, so no utility class can reach them.
- [ ] The UX redesign contract gains a "The rig (sanctioned exception)" section with the seven rig invariants. Its "do not reintroduce" list says the glow, gradient, and neon bans apply to the interface. The glossary gains Rig, Look, Broadcast program, Fly space, Floor, and House lights.
- [ ] Everything touched follows the design contract and the rig invariants: 12px type floor, AA contrast on faint text, uppercase mono for labels and data only, 36px pointer / 44px touch targets, no rig color or glow on interface elements, and signal amber as the only interface accent.
- [ ] Behavior is built test-first through what a listener can perceive or do (no class-name or DOM-nesting assertions). Existing shell and view tests stay green; test, typecheck, lint, and production build pass.
- [ ] The PR includes before-and-after screenshots at 1024×768 and 375×812 and a summary of what was checked at each width.
