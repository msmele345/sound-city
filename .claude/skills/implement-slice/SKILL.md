---
name: implement-slice
description: Build one ticket from docs/issues test-first, through review, screenshots and a PR into develop.
disable-model-invocation: true
argument-hint: [docs/issues/<track>/NN-slug.md | inline spec]
---

Input `$ARGUMENTS`

# Implement Slice

## 1. Find the ticket and branch
- If the input is a path, read that file. Tickets live at `docs/issues/<track>/NN-slug.md`. If the input is other text, treat it as an inline spec. If it is empty, ask which ticket to build.
- The ticket's **Spec:** line links its parent spec (`docs/<name>-spec.md`). Read the spec with the Read tool, not `cat`: specs overflow the Bash output limit.
- If the slice changes anything a user sees (`src/app/`, `src/components/`, `globals.css`), read `docs/ux-redesign.md`.
- If the current branch is not named for this ticket, cut `feat/<track>-<NN>-<slug>` from a freshly fetched `origin/develop`, such as `feat/light-rig-04-moving-show`. Never build a slice on a branch named for other work.

## 2. Build test-first
- The seams are the ones in the spec's Testing Decisions section. Use them without asking. If the spec names none, propose seams and confirm them with the user before any test is written.
- Hand the build to the `implementer` subagent. Your prompt carries the design: files, types, behavior, and the tests to write at each seam. Its agent file already covers the gates, the no-commit rule and the report, so leave those out. If `implementer` is not available, follow the `tdd` skill yourself.
- While it works, write files it will not touch, such as the shot list from step 4.
- When it reports, read its diff and rerun the gates yourself.

## 3. Review
- Call the Skill tool with `two-axis-review`: fixed point `develop`, working tree included, ticket and spec paths passed. Ask the Spec reviewer for a verdict on every checkbox in the ticket: met, partial or missing.
- Fix each finding that holds up. Step 5 ticks the boxes, so drop any finding that they are unticked.

## 4. Screenshots
Do this step when the slice changes anything a user sees or the ticket asks for before-and-after screenshots. Skip it otherwise.
- The key is the ticket's path under `docs/issues/` without `.md`, such as `light-rig/02-lights-button-and-house-lights`.
- Write a shot list at `scripts/screenshots/shots/<key>.ts` with one entry per state the slice changes. Copy the shape of the closest existing shot list in that folder. `docs/screenshot-fixture.md` documents the format.
- Run `git fetch`. Start one fixture server with `npm run dev:screenshots` and keep it running for this step. Point every capture at it: `npm run screenshots:pr -- <key> --after-url http://localhost:3000`, and `--url http://localhost:3000` for `rig:ceilings` and `rig:trace`. Stop it when the step is done.
- Read the printed verdict and touch report first. They list new targets under 44px, the share of pixels each state changed and any sideways scroll. Fix any regression the slice caused, then run the script again. Reruns reuse the cached before captures.
- To look at the change, open the one contact sheet the script names, or hand it to a Sonnet subagent that answers in text. Open a single capture only when the sheet is too small to judge it. Never read every PNG.
- When the captures are final, run the same command once more with `--publish`. It pushes them to the `screenshots` branch and prints the table. Keep the table for the PR body. Never commit `docs/screenshots/`: git ignores it.
- If capture fails, report the error and leave the screenshot box unticked.

## 5. Docs and ticket
- Update the docs whose facts the slice changed: `GLOSSARY.md` (what a term means, no numbers), `docs/ux-redesign.md` (how it behaves, with the numbers), `docs/screenshot-fixture.md` or the spec.
- Tick each box the Spec reviewer reported as met, one edit per box. Never tick boxes with one blanket substitution.
- Tick the screenshot box only if step 4 published images. Tick the PR box once the PR body in step 6 holds what it asks for.
- Set the ticket's `**Status:**` to `in-review`.
- Done when every box is either ticked on the reviewer's verdict or listed for the PR body as open, with the reason.

## 6. Commit and PR
- Run `npm test`, `npm run typecheck`, `npm run lint` and `npm run build`. All four must pass.
- Commit the code, the shot list, the docs and the ticket. Separate commits for code and docs are fine. Title the code commit `feat: <track> <NN> <ticket title>`, such as `feat: light rig 04 the moving show`.
- Push, then run `gh pr create --base develop` with the same title. The body holds:
  - links to the ticket and the spec
  - what changed
  - the screenshot table from step 4, and what you checked at each width
  - every box left open, with the reason
