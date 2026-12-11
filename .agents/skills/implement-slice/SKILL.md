---
name: implement slice
description:  Implement the provided spec, ticket or issue. Follow the conventions and patterns from the preloaded skills.
disable-model-invocation: true
argument-hint: [path/to/spec.md | path/to/ticket.md | path/to/issue.md | "spec or ticket file"]
skills:
  - tdd
  - code-review
---

Input `$ARGUMENTS`

# Implement Slice

## 1. Determine Input Type
* **If Input is empty (or literally `$ARGUMENTS`):** Look for `SPEC.md` in the root directory or ask the user what to build.
* **If Input looks like a file path** (e.g., ends in `.md`/`.txt` or resolves to an existing file): Read the file and treat its contents as the specification.
* **Otherwise:** Treat `$ARGUMENTS` directly as an inline feature description.

## 2. Gather Context To Understand the Repo
* **Read Repository Context:** Look for a `CONTEXT.md`, `CONCEPT.md`, or plan file in the root of the repo or under `docs/`. Ensure you understand the project before started.

## 3. Implement the slice
 - Invoke the skill `implement` and execute the required tasks of the spec or ticket, or issue. Follow the conventions and patterns from the preloaded skills.
 - Update the repository's context docs with any new relevant context or any new information learned during implementation.
 - Always check off the tracer bullets from an issue or ticket that were completed in a session.