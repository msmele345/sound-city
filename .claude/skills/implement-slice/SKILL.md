---
name: implement-slice
description:  Implement the provided spec, ticket or issue.
disable-model-invocation: true
argument-hint: [path/to/spec.md | path/to/ticket.md | path/to/issue.md | "spec or ticket file"]
---

Input `$ARGUMENTS`

# Implement Slice

## 1. Determine Input Type
* **If Input is empty (or literally `$ARGUMENTS`):** Look for a spec file in the `docs/specs` directory that  the branch name or ask the user what to build.
* **If Input looks like a file path** (e.g., ends in `.md`/`.txt` or resolves to an existing file): Read the file and treat its contents as the specification.
* **Otherwise:** Treat `$ARGUMENTS` directly as an inline spec description.

## 2. Gather Context To Understand the Repo
* **Read Repository Context:** Look for a `CONTEXT.md`, or `CONCEPT.md`file in the root of the repo or under `docs/`. Ensure you understand the project before started.

## 3. Implement the work
 - Implement the work in the spec or tickets.
 - Call the Skill tool with `tdd` where possible, at pre-agreed seams. Delegate the TDD work to the `@implementer`subagent. If this sub agent isnt available, implement the work yourself.
 - Call the Skill tool with `two-axis-review` before committing.
 - Commit your work to the current branch.
 - Call the Skill tool with `pr`


## 4. Screenshots
Do this step when the slice changes anything a user sees (`src/app/`, `src/components/`, `globals.css`) or the ticket asks for before-and-after screenshots. Skip it otherwise.
 - The key is the ticket's path under `docs/issues/` without `.md`, such as `light-rig/02-lights-button-and-house-lights`.
 - Write a shot list at `scripts/screenshots/shots/<key>.ts` with one entry per state the slice changes. Copy the shape of the closest existing shot list in that folder. `docs/screenshot-fixture.md` documents the format.
 - Stop every `next dev` you started in this checkout, then run `git fetch` and `npm run screenshots:pr -- <key>`.
 - Read the phone captures and the script's list of touch targets under 44px. Fix any regression the slice caused, then run the script again.
 - Commit `docs/screenshots/<key>/` and the shot list. Put the table the script printed in the PR body.
 - If capture fails, leave the screenshot box unticked and report the error. Do not tick it without the images.

## 5. Document
 - Update the repository's context docs with any new relevant context or new information learned during implementation.
 - Check off the tracer bullets in the Markdown documents from the issue, spec or ticket that was worked on to mark them as completed.
