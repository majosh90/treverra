# Establish coordination-handoffs sub-folder + add Kiwi handoff v1

Docs-only change inside `/tooling-docs/`. No code, no migrations, no DB writes.

## What gets created

1. **`tooling-docs/coordination-handoffs/`** — new sub-folder.

2. **`tooling-docs/coordination-handoffs/README.md`** — explains the sub-folder convention. Covers:
   - Purpose: project-coordination handoff docs capturing contracts between tools (Lovable, Cowork, others) at a moment in time — distinct from table handoffs at the root, which are evergreen reference material.
   - Versioning: filename suffix `_v1`, `_v2`, etc. as the contract evolves.
   - Lifecycle: `active` (work in progress) → `superseded` (replaced by a later version) → `historical` (work complete, doc kept as record of decisions made).
   - Why this exists: contracts that live only in chat history disappear when the chat ends; coordination decisions need to survive across sessions and across the Claude instances that work on Treverra (Lovable for the codebase, Cowork for the Kiwi MCP enrichment skill).
   - Cross-reference back to `../README.md` for the table-handoff convention.

3. **`tooling-docs/coordination-handoffs/kiwi_integration_handoff_v1.md`** — the Cowork-authored Kiwi integration handoff, pasted verbatim. No paraphrasing, no reformatting, no structural edits.

## What gets edited

4. **`tooling-docs/README.md`** — add a single new section describing the expanded folder layout:
   - Per-table reference docs at root level (e.g. `airports_handoff.md`) — evergreen, governed by the schema-doc regeneration rule.
   - Project-coordination handoff docs under `coordination-handoffs/` — versioned contracts between tools, captured at points in time.

   The existing regeneration rule, eight-element structure, and current-docs list are preserved unchanged.

## Out of scope

- Any Kiwi integration code or migration work (that's the next prompt).
- Edits to `airports_handoff.md` or any other existing file beyond `tooling-docs/README.md`.
- Any change outside `/tooling-docs/`.

## Acceptance

- `tooling-docs/coordination-handoffs/` exists.
- Its `README.md` documents the sub-folder convention per spec above.
- `kiwi_integration_handoff_v1.md` contains the handoff content verbatim.
- `tooling-docs/README.md` describes the expanded layout with no other content altered.
