---
name: implement-slice
description:  Implement the provided spec, ticket or issue.
disable-model-invocation: true
argument-hint: [path/to/spec.md | path/to/ticket.md | path/to/issue.md | "spec or ticket file"]
---

Input `$ARGUMENTS`

# Implement Slice

## 1. Determine Input Type
* **If Input is empty (or literally `$ARGUMENTS`):** Look for `SPEC.md` in the root directory or ask the user what to build.
* **If Input looks like a file path** (e.g., ends in `.md`/`.txt` or resolves to an existing file): Read the file and treat its contents as the specification.
* **Otherwise:** Treat `$ARGUMENTS` directly as an inline spec description.

## 2. Gather Context To Understand the Repo
* **Read Repository Context:** Look for a `CONTEXT.md`, or `CONCEPT.md`file in the root of the repo or under `docs/`. Ensure you understand the project before started.

## 3. Implement the work
 - Implement the work in the spec or tickets.
 - Call the Skill tool with `tdd` where possible, at pre-agreed seams. Delegate the TDD work to the `@implementer`subagent. If this sub agent isnt available, implement the work yourself.
 - Call the Skill tool with `code-review` before committing.
 - Commit your work to the current branch.

## 4. Document
 - Update the repository's context docs with any new relevant context or new information learned during implementation.
 - Check off the tracer bullets in the Markdown documents from the issue, spec or ticket that was worked on to mark them as completed.
