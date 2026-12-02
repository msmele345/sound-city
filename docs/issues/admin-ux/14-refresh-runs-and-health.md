# 14: Refresh runs and Source Health

**What to build:** Help a maintainer run a refresh safely and quickly see what happened. **Run refresh** cannot be started twice from the same page, and conflicts name the run already in progress. Recent runs show readable results and failures, with full logs one click away. Source Health shows its figures in a clear spec-sheet layout.

**Spec:** [Admin UX Refresh](../../admin-ux-refresh-spec.md) (user stories 23, 24, 25, 26, 27)

**Blocked by:** 06 (Review Queue route, pending badge, and live counts), 09 (Catalog Create disclosures)

**Status:** ready-for-agent

- [ ] Run refresh shows a pending state and is disabled from click until its request succeeds or fails. Repeated clicks send one request, and leaving and returning to Review Queue during the request does not enable the button.
- [ ] A 409 response shows the active run ID in the assertive alert, then enables the button again.
- [ ] A new run appears with its outcomes and review items as soon as its response arrives. If the follow-up reload fails, the run stays visible.
- [ ] The three most recent runs each show a readable status, Chicago date and time, existing result counts, and a source summary such as "2 of 3 sources succeeded". Unchanged sources still count as successful, and runs that have not started or finished have clear time labels.
- [ ] Each failed source shows its readable name and compact error in sentence-case sans. The full URL is available on inspection, and the target ID is shown if the source no longer exists. Run error summaries also use sentence-case sans.
- [ ] Each run's logs start closed behind a control that shows the log count and exposes `aria-expanded`. Opening one run does not open another, and log messages are not uppercase mono.
- [ ] Source Health shows last coverage and approval rate as spec-sheet readouts, using the current calculations and "—" when there is no value. It still says that operational health does not change enablement, trust, or confidence.
- [ ] Unit tests cover readable run labels and Chicago date-times. The existing refresh and 409 workflow tests still cover the same behavior.
- [ ] Everything touched follows the design contract: 12px type floor, AA contrast on faint text, uppercase mono for labels and data only, 36px pointer / 44px touch targets, and press feedback under 200ms that is off under reduced motion.
- [ ] Behavior is built test-first through what a maintainer can perceive or do (no class-name or DOM-nesting assertions). Admin API route tests are untouched; test, typecheck, lint, and production build pass.
- [ ] The PR includes before-and-after screenshots at 1024×768 and 375×812 and a summary of what was checked at each width.
