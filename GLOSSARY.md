# Sound City Glossary

The music-scene, style and interface vocabulary Sound City uses in specs, issues,
code and copy. Product and domain terms (event, review item, refresh run and so
on) live in [CONTEXT.md](CONTEXT.md).

## Scene

**House**:
Four-on-the-floor dance music that grew out of Chicago clubs in the 1980s. The app's home genre, alongside techno.

**Techno**:
Machine-driven, repetitive dance music, often darker and harder than house. Sound City treats it as a first-class genre with its own sub-genres.

**Underground**:
Events, rooms and artists outside the obvious mainstream listings: small venues, lesser-known lineups, parties found through promoters rather than big calendars. What the discovery level asks for.
_Avoid_: Niche, alternative, indie

**After-hours**:
A party that starts or runs late into the morning, after regular club close.
_Avoid_: Afters, late-late

**Door**:
How entry works at a venue: cover, lines, guest list and door policy. One of the venue signal categories.
_Avoid_: Entry, bouncer

## Styles

**Canonical style**:
A style tag the app filters on reliably. Today: house, techno, acid, melodic house, deep house, and the four techno sub-genres below. The list stays open; free-form styles are still allowed.

**Techno sub-genre**:
One of four canonical techno tags: melodic, groovy, hard and trance. Incoming variants normalize to them ("melodic techno" becomes melodic, "hard techno" becomes hard), but "hard house" is not hard: it stays its own style.
_Avoid_: Subgenre, sub-style

**Acid**:
House or techno built around the squelching TB-303 bassline. A canonical style.

## Taste dimensions

**Vibe**:
The feel a listener wants from a night: raw, deep, melodic or high-energy. Melodic as a vibe is not the melodic techno sub-genre; one describes a mood, the other tags an event's sound.

**Venue size**:
The room scale a listener prefers: small room, midsize club or warehouse. It is derived from a venue's capacity.
_Avoid_: Capacity (that is the venue's number; venue size is the preference bucket)

**Start time**:
When a listener wants to go out: early, late or after-hours.

## Interface

**Warehouse system**:
The app's industrial visual language: concrete neutrals, square structure, rules instead of cards, and a single accent color. The invariants are in [docs/ux-redesign.md](docs/ux-redesign.md). Not to be confused with the warehouse venue size.
_Avoid_: Theme, dark mode

**Signal color**:
The one amber accent, reserved for match scores, the current navigation item, section marks and focus rings.
_Avoid_: Accent, highlight, brand color

**Rule**:
A structural line that separates content and carries hierarchy, used where other designs use cards or shadows.
_Avoid_: Divider, border (when the role is meant), card

**Spec-sheet readout**:
Data laid out like an equipment spec sheet: an uppercase mono label above or beside its value.
_Avoid_: Stat tile, KPI card, metric card

**Quiet button**:
The default button style: low emphasis, square, ruled.
_Avoid_: Secondary button, ghost button

**Rig**:
The live light show behind the For You view: a room of truss rows lined with LED strips, with hero heads on the front rows throwing beams through the haze, lenses glowing on the rear rows and battens hung down the side walls, drawn behind the interface and capped so it never costs legibility. The one sanctioned exception to the no-glow rule. The invariants are in [docs/ux-redesign.md](docs/ux-redesign.md).
_Avoid_: Visualizer, background animation, effects

**Look**:
One of the rig's six named color states: Red room, Cyan cut, Violet haze, Green rig, Acid split and Cold. Each sets a room color (haze and back wall) and fixture colors, and may give the second hero row beams of their own (Green rig's white fan). A look holds for three minutes, then changes to the next over its last 8 bars by a rolling dark change.
_Avoid_: Theme, scene, palette

**Broadcast program**:
The rig's fixed 18-minute program, a pure function of wall-clock time, so every listener sees the same look at the same moment.

**Room**:
The rig's structure in one-point perspective, running the length of the venue behind For You: truss rows and spines receding toward a vanishing point at the center of the wordmark, 6 rows at `lg` and up and 4 below. The front row runs off both screen edges, and the rear rows fade into the haze.
_Avoid_: Scene, stage, set

**Back wall**:
The soft wash at the far end of the rig's room, in the look's back-wall color, glowing at the vanishing point behind the wordmark and held under the wordmark's ceiling. Off in house lights.

**Truss row**:
One lateral truss across the rig's room at a fixed depth, numbered from the front. A **spine** is a truss running front to back.

**Strip**:
The LED line along a truss row's lower chord, lit in the look's strip color. Spines carry no strip. Each row's strip goes dark with its row in a rolling dark change.
_Avoid_: Slab, light bar, panel

**Hero head**:
A moving head hung from one of the front truss rows (the front two at `lg` and up, the front one below) that throws a long beam the full height of the viewport. Each head carries its own pan, tilt, intensity and converge weight, performs the look's cues, and goes dark with its row in a rolling dark change.
_Avoid_: Spotlight

**Resting tilt**:
A hero row's tilt at rest: 8° on the front row, 16° on the second. Tilt above it leans the beam upstage, away from the listener, so its beam swings toward the vanishing point, about 60% of the way at a tilt-wave peak. The converge applies on top. At or below the resting tilt a beam points along its pan alone, so only the tilt wave swings.

**Lens**:
A head on a rear truss row, drawn as a glowing point in the haze with a short soft cone and no long throw. Lenses fade toward the haze color with depth and chase from the front row to the back, one step per bar.

**Batten**:
A vertical LED bar hung from one end of a truss row, lit in the look's batten color. Each row has one at each end, so the battens form side walls that recede toward the vanishing point: rear battens are shorter, closer to the center and fade toward the haze color. The front battens run on down the open gutters below the fly space, at most one per 48px of gutter, and never enter the content column. None below `lg`. Battens chase from the front row to the back, one row per bar, and go dark with their row in a rolling dark change.
_Avoid_: Edge bar

**LED wall**:
The band of four sections hung from truss row 1, facing the listener, just below row 1's hero heads and above the fly space's feather into the floor. Centered on row 1, which in perspective is not the center of the screen. Dark in every look: a black face that hides the truss, strips and lenses behind it, with a thin edge catching the room's haze color. Hero beams draw in front of it. It goes dark and returns with row 1 in a rolling dark change. None below `lg`, and none in the CSS still.
_Avoid_: Screen (the display), slab, panel (an interface token), video wall

**Section**:
One of the LED wall's four parts: a 2:1 landscape rectangle, a third of its width from the next.

**Haze**:
The atmosphere in the rig's room, in the look's room color. Two layers drift at different speeds (a larger near layer over 32 bars, a finer far layer over 64), and haze shows only where light falls on it. A hero beam lights the haze in the beam's own color, so it reads as a shaft of light: strongest near the lamp in the fly space, and no brighter than the room haze further down.
_Avoid_: Fog effect, smoke

**Dark change**:
A fixture changing color at zero intensity, so no color is ever blended. A **rolling** dark change travels from the front truss row to the back, half a bar per row, while the room's haze crossfades through neutral underneath.

**Cue**:
One of the five moves the hero heads perform: fan, cross, tilt wave, parallel rake and converge. Each look runs six 16-bar cue slots; non-converge slots morph from the move before over their first 4 bars, and the converge morphs over its 8-bar gather.
_Avoid_: Animation, preset

**Phrase arc**:
A look's build, peak and breakdown over its 96 bars: it rises over bars 0 to 64, holds through the converge, and falls into the look change. It sets how many hero heads are lit, the haze density and the lens brightness.

**Converge**:
The cue in bars 64 to 80 of every look, where the hero beams gather and cross at the **converge point**, in the fly space above the wordmark, at bar 72, carry on down to pool on the wordmark, then release. The front row's inner heads gather first. Reduce motion holds this pose.

**Fly space**:
The headroom above the For You masthead where the front of the rig's room hangs.
_Avoid_: Hero, banner

**Floor**:
The zone behind the content column where rig light may only tint the concrete.
_Avoid_: Scrim, overlay, panel

**Lights**:
The listener's switch for the rig: a toggle in the For You masthead, on by default and remembered in the browser (`sound-city.lights.v1`). Off drops the rig to house lights.
_Avoid_: Light show toggle, effects switch

**House lights**:
The rig's parked, dim state when Lights is off: the bare truss rows and spines at 15% in cold white, with no strips, battens, hero heads, lenses or haze.
