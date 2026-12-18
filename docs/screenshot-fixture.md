# Screenshot fixture

Local-only catalog for UX screenshots, including the visual commits on
[issue #31](https://github.com/msmele345/sound-city/issues/31).

`getCatalogStore()` serves `launchCatalogData` when `DATABASE_URL` is unset.
Those events are dated May 22, May 24, and May 30, 2026. They are already in
the past, so once past events are filtered out of the public feed the in-memory
catalog is empty. This fixture replaces that clone with a denser catalog whose
dates are shifted relative to today: tonight, later this week, and further out.
It is off unless you opt in, and it never runs in production or preview.

## Run

Leave the real database unset. Do not point this at Neon, and do not run
`db:seed` or `db:migrate` for these screenshots.

```bash
DATABASE_URL= SOUND_CITY_SCREENSHOT_FIXTURE=1 npm run dev
```

The same command is saved as:

```bash
npm run dev:screenshots
```

Both use macOS and Linux shell syntax (`NAME=value` before the command, and an
empty `DATABASE_URL=`). `dev:screenshots` sets `DATABASE_URL` to an empty value
in the Next.js process. Next.js still reads `.env.local`, but it does not
replace a variable that is already set, so a `DATABASE_URL` in that file does
not win.

Open [http://localhost:3000](http://localhost:3000). The Latest Events section
is `#events`.

Event dates are chosen once, when the in-memory store is first built in that
process. Restart the dev server before a screenshot session so "tonight" is
computed from the current time.

The flag is `SOUND_CITY_SCREENSHOT_FIXTURE=1`. Any other value, including an
unset variable, keeps the normal launch catalog. A non-empty `DATABASE_URL`
always selects Postgres and ignores the flag. An empty `DATABASE_URL` does
not. The fixture also stays off when `VERCEL_ENV` is `production` or `preview`,
and when `NODE_ENV` is `production` (`next build` / `next start`).

## What the catalog contains

The three launch events keep their Chicago wall-clock times and their original
source lines. Family Matters stays at 9:00pm, Lemtom and Jeremy Olander at
10:00pm. The earliest show is placed on today's Chicago date when that time is
still ahead, and on tomorrow when it is not. The other shows keep the same
number of days between them. Extra events, two more artists, and a fourth venue
(Fixture Warehouse) give the feed, day grouping, artist directory, venue
directory, and Saved view enough rows to exercise: multiple events per venue,
listening links on every artist, and several styles.

## Screenshot widths

Capture visual changes at:

- Desktop: 1024×768
- Phone: 375×812

Scroll to the view under test. On the current single-page dashboard, the event
feed is the Latest Events section.

## Before and after screenshots for a PR

`npm run screenshots:pr` captures every state a PR changes, at both widths, on
the base branch and on your change. With `--publish`, it pushes the captures to
the `screenshots` branch and prints the table for the PR body.

```bash
npm run screenshots:pr -- admin-ux/11-catalog-relationship-pickers
npm run screenshots:pr -- admin-ux/11-catalog-relationship-pickers --publish
```

The argument is a key. It names the shot list at
`scripts/screenshots/shots/<key>.ts` and the output folder
`docs/screenshots/<key>/`. Each file is saved as
`before/<state>-1024.png` or `after/<state>-375.png`. Git ignores
`docs/screenshots/`, so the images never reach `develop`.

The script:

1. Looks for a cache of the base's captures under
   `node_modules/.cache/sound-city-shots/`. The cache is keyed by the base
   commit and the capture code (the shot list and the top-level
   `scripts/screenshots/*.ts` files), so editing either one recaptures the
   base. A rerun during a slice reuses the base captures and starts no base
   server.
2. On a cache miss, checks out the base (`origin/develop` unless you pass
   `--before <ref>`) in a temporary git worktree that borrows this checkout's
   `node_modules`, and starts `next dev` there on port 3100 on webpack, because
   Turbopack refuses a symlinked `node_modules`. Run `git fetch` first so
   `origin/develop` is current.
3. Captures your change from `--after-url` if you pass one, or else starts
   `next dev` on the working tree on port 3200. Both servers run the screenshot
   fixture with `DATABASE_URL` and `ADMIN_SECRET` empty.
4. Opens each state at every width of the shot list, 1024×768 and 375×812 by
   default. Each width runs in its own browser context at the same time. The
   phone width emulates a touch device, so `pointer-coarse:` rules apply.
5. Prints, in this order:
   - the touch targets under 44px in each phone capture that the base did not
     have;
   - a verdict line per after capture: the share of pixels that changed against
     the base, and `CHECK` when the page scrolls sideways;
   - the path of a contact sheet, one image with every state's before and after
     at every width;
   - with `--publish`, the commit it pushed to `screenshots` and the markdown
     table that links to it. Without it, a reminder to publish.
6. Stops the servers it started and removes the temporary checkout.

Read the printed verdict before you open any image. Open the contact sheet to
look at a change, and open a single capture only when the sheet is too small to
judge it. The moving rig changes a fraction of a percent between two captures of
the same code, so treat changes under about 1% on rig shots as noise.

Options:

| Option | Default | Use |
|---|---|---|
| `--before <ref>` | `origin/develop` | The ref to show as "before" |
| `--after <ref>` | the working tree | Capture a ref instead of your uncommitted work |
| `--after-url <origin>` | none | Capture the working tree from a fixture server already running, such as `npm run dev:screenshots` on `http://localhost:3000` |
| `--out <dir>` | `docs/screenshots/<key>` | Save somewhere else, such as a scratch folder |
| `--no-cache` | cache on | Recapture the base even when a cache exists |
| `--publish` | off | Push the captures to the `screenshots` branch and print the PR table |

Without `--after-url`, stop any `next dev` you already have running in this
checkout first. Next.js allows one dev server per project folder. With
`--after-url`, keep one `npm run dev:screenshots` running for the whole slice
and point `screenshots:pr`, `rig:ceilings --url` and `rig:trace --url` at it.

### The screenshots branch

`screenshots` holds the images the PR tables show. It is never merged, and it
shares no history with `develop`. Each `--publish` adds one commit that
replaces `<key>/` with this run's captures and keeps every other key. The
script commits through a temporary git index, so your checkout, its branch and
your uncommitted work stay as they were. The table links to that commit, not
to the branch, so publishing the key again later does not change the images in
an earlier PR. Publish once, when the captures are final. Each publish pushes
one more commit of images to the repository.

Captures from before this branch existed are in the history of `develop` and of
each PR's feature branch.

### Write a shot list

A shot list exports `shots`, one entry per state. `capture` brings the page
into the state and returns the region to capture. Return nothing to capture the
whole viewport. Set `sides: ["after"]` for a state the base does not have.

```ts
import type { Shot } from "../../plan";

export const shots: readonly Shot[] = [
  {
    name: "event-create",
    title: "event create",
    path: "/admin?section=events",
    capture: async (page) => {
      await page.getByRole("button", { name: "New event" }).click();
      return page.getByRole("form", { name: "Create event" });
    },
  },
];
```

Regions are cut from a full-page render, so a sticky header does not cover
them. To show a validation message without the browser's own bubble, call
`form.checkValidity()` instead of clicking submit.

### Pinning the rig with `?rig-at=`

The rig on For You runs on the **broadcast program**: its state is a function
of wall-clock time, so two captures taken a minute apart show different looks.
Add `?rig-at=<seconds>` to a For You URL to freeze program time for a
screenshot:

```text
http://localhost:3000/?rig-at=630
```

The value is seconds into the 18-minute (1080 s) program. The show stops moving
at that moment: beams, battens, and the room hold still, and the page shows the
same picture on every load. Values from 1080 up wrap around the cycle. A missing,
negative, or non-numeric value is ignored, and the rig follows the live clock.
Production builds (`NODE_ENV=production`) ignore the parameter, so it only works
on `next dev`.

Each look's change into the next fills the last 8 bars (15 s) of its window:
a rolling dark change for the fixtures, front row to back, and a crossfade
through neutral for the room. The hero heads run a cue list of 16-bar slots,
and bars 64 to 80 of every look are the converge. Its peak, bar 72 (135 s into
the window), is when the beams meet behind the wordmark and every hero head is
lit.

| Look | Window | Mid-hold | Converge peak | Change into the next look | Mid-change |
|---|---|---|---|---|---|
| Red room | 0–180 s | 90 | 135 | 165–180 s, into Cyan cut | 172.5 |
| Cyan cut | 180–360 s | 270 | 315 | 345–360 s, into Violet haze | 352.5 |
| Violet haze | 360–540 s | 450 | 495 | 525–540 s, into Green rig | 532.5 |
| Green rig | 540–720 s | 630 | 675 | 705–720 s, into Acid split | 712.5 |
| Acid split | 720–900 s | 810 | 855 | 885–900 s, into Cold | 892.5 |
| Cold | 900–1080 s | 990 | 1035 | 1065–1080 s, into Red room | 1072.5 |

The pin sets program time only. The other rig states still apply on top of it:

- **Lights off** shows house lights at any pinned time. A shot list that needs
  the show turns Lights back on first, because shots at one width share a page
  and its localStorage.
- **Reduce motion** shows the pinned look's converge pose, held still.
- **No WebGL2** shows the CSS still of the pinned look. The still never
  changes look, so a pin inside a change shows one look, and only the WebGL
  renderer draws the rolling dark change.

The page still fades up over 2.4 s on arrival, so wait about 3 s before a
capture. The rig shot lists under `scripts/screenshots/shots/light-rig-2/`, and
`npm run rig:ceilings`, use these pins. `npm run rig:trace` leaves the
parameter off, because a pinned show has no motion to measure.

### Playing the rig from a point with `?rig-play=`

`?rig-at=` freezes one frame. To watch a stretch of the show move, add
`?rig-play=<seconds>` instead: the show starts that many seconds into the
program and plays on in real time from there, wrapping at 1080 s back to Red
room.

```text
http://localhost:3000/?rig-play=375
```

The value is seconds into the program, as for `?rig-at=`. To start look `n`
(counting from 0 in the table above, Red room first) at bar `b` of its window:

```text
seconds = n × 180 + b × 1.875
```

So `?rig-play=375` (2 × 180 + 8 × 1.875) opens Violet haze at bar 8, and
`?rig-play=480` (2 × 180 + 64 × 1.875) opens its converge. The parsing rules
match `?rig-at=`: values from 1080 up wrap, a missing, negative, or non-numeric
value is ignored, and production builds ignore the parameter. If both are
given, `?rig-at=` wins and the frame stays frozen. Lights off, reduce motion,
the hidden-tab pause, and the phone scroll-away stop behave as without it; a
hidden tab doesn't hold the show back, so it resumes where the offset clock
has reached, as the broadcast clock does. Each later round-three ticket uses
it to watch its change move.

### Rig pixel ceiling check

`npm run rig:ceilings` checks that the rig never lights the background past a
zone's luminance ceiling (see the rig section of
[ux-redesign.md](ux-redesign.md#the-rig-sanctioned-exception)). It starts
`next dev` on the fixture at port 3300, or uses a server you name:

```bash
npm run rig:ceilings -- --url http://localhost:3000 --renderer webgl --out /tmp/rig
```

| Option | Default | Use |
|---|---|---|
| `--url <origin>` | starts its own server | Check a server that is already running |
| `--renderer webgl\|still\|both` | `both` | Check one renderer. `still` removes WebGL2 from the page |
| `--only <text>` | every pin | Check only the pins whose label contains the text, such as `converge` or `Cold` |
| `--out <dir>` | none | Save every capture, to look at a failure |

It pins each look at mid-hold and at its converge peak, and each pair of
consecutive looks at the midpoint of the rolling dark change (eighteen pins,
including Cold into Red room)
with
[`?rig-at=`](#pinning-the-rig-with-rig-at), hides the content column with
`visibility: hidden` (the layout and zone rects do not move), and checks:

- the brightest pixel in the floor, the wordmark, and the stripe against each
  zone's luminance ceiling,
- the median luminance in the 32px floor band below the fly space against its
  lower bound (at least halfway from `--color-bg` to the floor ceiling), and
- 4px luminance steps along scanlines crossing each zone edge (fly space,
  gutters, and wordmark into the floor)

at 1440×900, 1024×768, and 375×812, at the top of the page and scrolled into
the feed, for both renderers. It prints one PASS or FAIL line per check and
exits non-zero on any failure. Like `screenshots:pr`, it needs this checkout's
dev server slot, so stop any other `next dev` here first.

### Rig cost checks

Two local checks cover the rig's cost budgets from
[the light rig spec](light-rig-spec.md#renderer).

`npm run rig:budget` reads the last `npm run build` output. It finds the
renderer chunk by a uniform name in its shader, checks that it is at most 12 kB
gzipped, and checks that every page's first-load JS (the root main files, the
route's entries, and its synchronous client chunks) leaves it out. It also
checks that For You's first load holds the rig layer, so an empty first-load
set cannot pass. Run `npm run build` first.

`npm run rig:trace` starts `next dev` on the fixture at port 3400, or uses a
server you name, and drives Google Chrome on the machine's GPU:

```bash
npm run rig:trace -- --url http://localhost:3000 --cpu-throttle 4 --out /tmp/rig-trace
```

| Option | Default | Use |
|---|---|---|
| `--url <origin>` | starts its own server | Trace a server that is already running |
| `--cpu-throttle <rate>` | `1` | Slow the CPU, as DevTools does, to stress the JS numbers |
| `--out <dir>` | none | Save each trace, to open in the DevTools Performance panel |

At 1440×900 it records 5 s of the live show at two moments: the converge peak
and the middle of a rolling dark change. It starts the broadcast clock at a
program time before each and lets it run, so frames are not skipped. It reports
main-thread JS per animation frame, the trace's GPU process time per rig frame,
and, where Chrome exposes `EXT_disjoint_timer_query_webgl2`, the summed GPU
time of every draw in a frame (the haze and light passes) from timer queries.
The timer queries measure the shaders themselves and are the number to hold to
the 4 ms budget. At 375×812 it checks that the rig draws at the top of the
page, that the page has no horizontal scrolling, that the nav and the top of
For You are on the first screen, and that no rig frames are drawn once the feed
is on screen. Against `next dev` the JS numbers include development React, so
they are an upper bound. The budgets name an Apple M1–class machine: report the
GPU the script prints.

### Rig behavior and live cycle checks

Two more local checks drive For You the way a listener does. Both run Google
Chrome on the machine's GPU. Each starts `next dev` on the fixture, or uses a
server you name with `--url`. Like the others, they need this checkout's dev
server slot.

`npm run rig:behavior` (port 3500) checks, at 1440×900, 1024×768 and 375×812:

- **Accessibility.** The rig and fly space are `aria-hidden`, take no pointer
  events, and hold nothing focusable. The page's aria snapshot is the same with
  and without them, and it names Lights once. Tab order runs Skip to content,
  then Lights, then the nav. Enter and Space toggle Lights, and focus stays on
  it.
- **Controls during the live show.** Tune, a style option, a vibe option,
  Reset to defaults, Save, Mark attended, Dismiss and Undo, the Next up links,
  the event title links and all five nav links each hit-test to themselves, not
  the rig, and work. The show keeps drawing afterwards.
- **States.** Lights off parks the rig and survives a reload. A hidden tab
  draws nothing, and a restored one draws again. Reduce motion holds a still
  frame and applies live in both directions. Without WebGL2, the CSS still takes
  over and Lights still works.

`--only a11y|controls|states` runs one group. The check changes the fixture's
saved and attended state as it goes and puts it back.

`npm run rig:cycle` (port 3600) watches the live show at 1440×900 with the
interface hidden, twice a second, for one full 18-minute cycle plus one look
change:

```bash
npm run rig:cycle -- --url http://localhost:3000 --seconds 1095 --out /tmp/rig-cycle.csv
```

| Option | Default | Use |
|---|---|---|
| `--url <origin>` | starts its own server | Watch a server that is already running |
| `--seconds <n>` | `1095` | Watch for less, such as one look (`180`) |
| `--hz <n>` | `2` | Samples per second, at most 10 |
| `--out <file>` | none | Save every sample as CSV, with its look and bar |

The pinned pixel check sees 18 moments, and this check sees what happens
between them. It fails on any pixel in the amber band, on the floor's brightest
pixel passing its ceiling, and on a brightness reversal on the floor: a rise
and a fall, each at least 10% of the zone's peak, inside 1 s. A reversal in the
fly space or the gutters only warns, with the look and bar where it happened.
A beam sweeping through a zone moves its mean the same way a flashing fixture
would, and the program's per-fixture flash guard already rules out the flash.
The gutters can warn near bar 65 of a look, as the outer front beams leave
them for the converge. At 2 Hz the check can
miss a one-frame event, so it is evidence for the human watch, not a
replacement.

`npm run rig:gutter` (port 3700) measures those bars directly. It pins each
look every quarter bar from bar 54 to bar 74, at 1440×900 and 1024×768, with
the interface hidden, and reads the gutters' mean luminance:

```bash
npm run rig:gutter -- --url http://localhost:3000 --look cyan-cut --out /tmp/gutter.csv
```

| Option | Default | Use |
|---|---|---|
| `--url <origin>` | starts its own server | Sweep a server that is already running |
| `--look <id>` | every look | Sweep one look; repeat the flag for more |
| `--out <file>` | none | Save every sample as CSV: look, width, bar, gutter |

Bars 54 to 62 are one batten chase before the converge, and they are the
reference: the chase alone swings the 1024×768 gutter by about 70% from its
bar-62 trough. Over bars 62 to 74 the gutter fails when it goes more than 30%
under the reference's low or over its high, or when it has a rise and a fall,
each at least 10% of its peak, inside 1 s (the cycle check's reversal rule).
Like `rig:cycle`, it runs Google Chrome on the machine's GPU. A full sweep takes
about 13 minutes.

### The Next.js dev badge

With `SOUND_CITY_SCREENSHOT_FIXTURE=1`, `next.config.ts` turns off the dev
badge, so manual sessions on `npm run dev:screenshots` are not covered by it
either. The script also hides the badge with CSS, for base refs older than that
setting.

### Not built yet

An image diff (`pixelmatch` or `odiff`) that marks which parts of a pair changed
would let a reviewer look at those parts first. This is local tooling. Visual
regression in CI stays out of scope, as
[the admin UX refresh spec](admin-ux-refresh-spec.md) says.
