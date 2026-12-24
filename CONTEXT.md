# Sound City

A discovery tool for Chicago's house and techno scene: a curated catalog of
events, venues and artists, each backed by verified provenance, ranked for each
listener by a local taste profile, and kept fresh by a review-first refresh pipeline. This file is the
project's only glossary: product, music-scene, interface and light-rig terms.
It says what each term means; how the interface and the rig behave, with their
numbers, is in [docs/ux-redesign.md](docs/ux-redesign.md).

## Catalog

**City**:
The market a catalog record belongs to. Every record is city-scoped; Chicago is the only city today.

**Venue**:
A physical space that hosts events, with a neighborhood, a location and a capacity.
_Avoid_: Club, location, space

**Artist**:
A DJ, live act or collective who plays events.
_Avoid_: Performer, act, DJ (as a model name)

**Event**:
A dated night at one venue with a lineup of artists and a set of styles.
_Avoid_: Party, show, listing, gig

**Lineup**:
The artists booked for an event.
_Avoid_: Bill, roster

**Artist Link**:
A curated listening or profile destination for an artist, of one kind: official, SoundCloud, Bandcamp, YouTube or Resident Advisor. Never a generated search link or an embed.
_Avoid_: Social link, player

**Venue Signal**:
A curated, sourced note about a venue in one category: sound, crowd, room, door or layout.
_Avoid_: Review, rating

**Showcase Artist**:
The one artist highlighted each week, with context, artist links and upcoming events.
_Avoid_: Featured artist, artist of the week

## Styles

**Style**:
An open-ended tag describing an event's or artist's sound. Canonical styles get reliable filtering; free-form styles are still allowed.
_Avoid_: Genre (as a field name), category

**Canonical style**:
A style tag the app filters on reliably. Today: house, techno, acid, melodic house, deep house, and the four techno sub-genres below. The list stays open; free-form styles are still allowed.

**Techno sub-genre**:
One of four canonical techno tags: melodic, groovy, hard and trance. Incoming variants normalize to them ("melodic techno" becomes melodic, "hard techno" becomes hard), but "hard house" is not hard: it stays its own style.
_Avoid_: Subgenre, sub-style

**Acid**:
House or techno built around the squelching TB-303 bassline. A canonical style.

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

## Provenance

Bare "source" is ambiguous here. Say **provenance** for the page behind a
published record, and **source target** for a URL that refresh checks.

**Provenance**:
The single public page that backs a published catalog record: its title, URL and last-verified date. Each published record has exactly one.
_Avoid_: Source (alone), reference, citation

**Last Verified**:
The date a maintainer or an approved refresh last confirmed a record against its provenance.
_Avoid_: Updated at, freshness date

**Trust Signal**:
What a listener sees about a record's provenance: the provenance link and last-verified date. Never parser names, confidence or ingestion status.

## Personalization

**Listener**:
A public user of the app. Listeners have no account; everything about them lives in their own browser.
_Avoid_: User (when the admin could be meant), customer

**Taste Profile**:
A listener's stated preferences: styles, vibe, venue size, start time and discovery level.
_Avoid_: Settings, preferences, profile (alone)

**Vibe**:
The feel a listener wants from a night: raw, deep, melodic or high-energy. Melodic as a vibe is not the melodic techno sub-genre; one describes a mood, the other tags an event's sound.

**Venue size**:
The room scale a listener prefers: small room, midsize club or warehouse. It is derived from a venue's capacity.
_Avoid_: Capacity (that is the venue's number; venue size is the preference bucket)

**Start time**:
When a listener wants to go out: early, late or after-hours.

**Discovery Level**:
How strongly a listener wants lesser-known events (small rooms, outside the mainstream neighborhoods) weighted above familiar ones.
_Avoid_: Underground slider, obscurity

**Save** / **Dismiss** / **Attended**:
The three explicit actions a listener takes on an event, each a recommendation signal. Dismiss can be undone.
_Avoid_: Like, hide, check-in

**Recommendation**:
An event ranked for a listener, with a match score and a one-sentence reason.

**Match Score**:
How well an event fits a taste profile, shown as a percentage.
_Avoid_: Rating, relevance

## Maintenance

**Maintainer**:
The person who curates the catalog and works the review queue, unlocked by the admin secret.
_Avoid_: Admin user, editor, moderator

**Source Owner**:
The entity a group of source targets belongs to: a listing platform, venue, artist, promoter or ticketing outlet.

**Source Target**:
One configured URL that a refresh run may fetch, with a source type, parser strategy, trust level, cadence and enabled flag.
_Avoid_: Feed, scraper, source (alone)

**Trust Level**:
How much a maintainer trusts a source target: primary, supporting or experimental. Set only by a maintainer.

**Cadence**:
Whether a source target refreshes only when triggered (manual) or also on the daily schedule (daily). New targets start manual and are promoted after certification.

**Certification**:
Proving a source target is safe for the daily schedule: fixture tests pass, a manual check passes, and an immediate repeat run creates no new review items.

**Refresh Run**:
One execution of the refresh pipeline for a city, triggered manually or on schedule. It ends succeeded, partial, failed or skipped.
_Avoid_: Sync, import, crawl, job

**Target Outcome**:
The result of one source target within one refresh run: succeeded, failed, skipped or unchanged.

**Source Event**:
One event as a single source target describes it, identified by that target's own stable key.

**Observation**:
The remembered latest version of a source event, used to suppress unchanged items and detect material changes on later runs.

**Material Change**:
A change to a source event in a field that matters to the catalog (title, time, venue, lineup, URL, price, age policy, styles or cancellation). Formatting and evidence wording are not material.

**Review Item**:
A proposed catalog change waiting on a maintainer's decision. Nothing reaches the public catalog without one being approved.
_Avoid_: Draft (alone), suggestion, ticket

**Lane**:
The kind of work a review item represents: new event, proposed update, possible duplicate, stale task or source health.

**Draft**:
The proposed contents of a new record inside a review item. A new event's draft may carry linked artist and venue drafts that publish with it, all or nothing.

**Proposed Update**:
A review item that changes an existing event, approved field by field.

**Possible Duplicate**:
A review item whose match to an existing event is too uncertain to call an update.

**Stale Task**:
A review item flagging an outdated catalog record, such as a past event or a broken provenance link. It never deletes or archives anything on its own.

**Conflict**:
A disagreement on a major field between source targets, or between a source target and the catalog. The maintainer must choose. Cancellation is a conflict only; there is no cancelled event state.

**Evidence**:
The URLs, excerpts and hashes from source targets that back a review item. A review item may have many; at publish time the best-trusted one becomes the record's single provenance.

**Approve** / **Reject**:
A maintainer's decision on a review item. Rejection needs a reason. A pending item whose event has already started is rejected automatically with the reason "event passed".

**Publish**:
Turning an approved review item into catalog records.

**Operational Health**:
A source target's health derived from recent target outcomes: healthy, degraded or failing. It is advisory: it never disables a target or changes its trust.
_Avoid_: Confidence (a separate, maintainer-set adjustment)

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

## Light rig

The light show behind For You. Every number (angles, timings, counts, pitches)
is in [docs/ux-redesign.md](docs/ux-redesign.md#rig-numbers).

### The room

**Rig**:
The live light show drawn behind the For You view, and the one sanctioned exception to the no-glow rule. It never costs the interface legibility.
_Avoid_: Visualizer, background animation, effects

**Room**:
The rig's structure in one-point perspective: truss rows and spines receding toward a vanishing point at the center of the wordmark.
_Avoid_: Scene, stage, set

**Back wall**:
The soft wash at the far end of the room, glowing at the vanishing point behind the wordmark.

**Truss row**:
One lateral truss across the room at a fixed depth, numbered from the front. A **spine** is a truss running front to back.

**Haze**:
The drifting atmosphere in the room, visible only where light falls on it. A hero beam lights the haze in the beam's own color; everything else lights it in the look's room color.
_Avoid_: Fog effect, smoke

**Fly space**:
The headroom above the For You masthead where the front of the room hangs.
_Avoid_: Hero, banner

**Floor**:
The zone behind the content column where rig light may only tint the concrete.
_Avoid_: Scrim, overlay, panel

### Fixtures

**Strip**:
The LED line along a truss row's lower chord. Spines carry none.
_Avoid_: Slab, light bar, panel

**Hero head**:
A moving head on one of the front truss rows that throws a long beam the full height of the viewport and performs the look's cues.
_Avoid_: Spotlight

**Resting tilt**:
A hero row's tilt at rest. Tilt above it leans the beam upstage, away from the listener and toward the vanishing point.

**Lens**:
A head on a rear truss row, drawn as a glowing point in the haze with a short soft cone and no long throw.

**Batten**:
A vertical LED bar hung from one end of a truss row. Together the battens form the room's side walls, and the front ones run on down the gutters.
_Avoid_: Edge bar

**LED wall**:
The band of four sections hung from truss row 1, facing the listener, behind the hero beams and in front of the truss, strips and lenses.
_Avoid_: Screen (the display), slab, panel (an interface token), video wall

**Section**:
One of the LED wall's four parts.

### The show

**Look**:
One of the rig's six named color states: Red room, Cyan cut, Violet haze, Green rig, Acid split and Cold. Each sets a room color, a back-wall color and fixture colors.
_Avoid_: Theme, scene, palette

**Broadcast program**:
The rig's fixed, repeating program of looks, set by wall-clock time alone, so every listener sees the same look at the same moment.

**Dark change**:
A fixture changing color at zero intensity, so no color is ever blended. A **rolling** dark change travels from the front truss row to the back, and is how one look becomes the next.

**Cue**:
One of the five moves the hero heads perform: fan, cross, tilt wave, parallel rake and converge.
_Avoid_: Animation, preset

**Phrase arc**:
A look's build, peak and breakdown. It sets how many hero heads are lit, the haze density and the lens brightness.

**Converge**:
The cue every look peaks on: the hero beams gather, cross at the **converge point** in the fly space above the wordmark, carry on down to pool on the wordmark, then release.

**Lights**:
The listener's switch for the rig, a toggle in the For You masthead.
_Avoid_: Light show toggle, effects switch

**House lights**:
The rig's parked, dim state when Lights is off: bare truss rows and spines, with every fixture and the haze off.
