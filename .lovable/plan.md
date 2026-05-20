# Establish coordination-handoffs sub-folder + add Kiwi handoff v1

Docs-only change inside `/tooling-docs/`. No code, no migrations, no DB impact.

## Files

1. **Create** `tooling-docs/coordination-handoffs/README.md` — explains the sub-folder convention:
   - Purpose: project-coordination handoff docs capturing contracts between tools (Lovable, Cowork, others) at a moment in time. Distinct from table handoffs (evergreen reference).
   - Versioning: `_v1`, `_v2`, … suffix as contracts evolve.
   - Lifecycle: active → superseded → historical.
   - Why it exists: chat-only contracts vanish; coordination decisions must survive across sessions and across the Claude instances working on Treverra (Lovable = codebase, Cowork = Kiwi MCP enrichment skill).
   - Cross-reference back to `../README.md` for the table-handoff convention.

2. **Create** `tooling-docs/coordination-handoffs/kiwi_integration_handoff_v1.md` — verbatim copy of the uploaded `treverra_lovable_kiwi_handoff_v1.md` (all 355 lines, no edits, no paraphrasing).

3. **Update** `tooling-docs/README.md` — add a short section describing the expanded layout:
   - Per-table reference docs at root (e.g. `airports_handoff.md`) — evergreen, kept in sync via the schema-doc regeneration rule.
   - Project-coordination handoff docs under `coordination-handoffs/` — versioned, time-stamped contracts between tools.
   - Everything else in the existing README (regeneration rule, eight-element structure, current docs list) is preserved unchanged.

## Out of scope

- No actual Kiwi integration work (that's the next plan).
- No edits to `airports_handoff.md` or anything outside `/tooling-docs/`.
- No modification of the Kiwi handoff content.
