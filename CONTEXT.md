# Sound City

A discovery tool for Chicago's house and techno scene: a curated catalog of
events, venues and artists, each backed by verified provenance, ranked for each
listener by a local taste profile, and kept fresh by a review-first refresh pipeline. This file is the
product's domain language; music-scene and genre vocabulary lives in
[GLOSSARY.md](GLOSSARY.md).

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

**Style**:
An open-ended tag describing an event's or artist's sound. Canonical styles get reliable filtering; free-form styles are still allowed. See [GLOSSARY.md](GLOSSARY.md#styles).
_Avoid_: Genre (as a field name), category

**Showcase Artist**:
The one artist highlighted each week, with context, artist links and upcoming events.
_Avoid_: Featured artist, artist of the week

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
