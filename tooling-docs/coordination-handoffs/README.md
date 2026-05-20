# /tooling-docs/coordination-handoffs/

Project-coordination handoff docs: contracts between the tools that build Treverra, captured at a moment in time.

## What lives here

Docs in this sub-folder describe **agreements between systems** — most often between Lovable-side Claude (this codebase, Edge Functions, migrations) and Cowork-side Claude (Claude Desktop running the Kiwi.com MCP enrichment skill). They cover schema contracts, write-path responsibilities, decision logs, pre-flight checklists, and integration test plans for a specific cross-tool workstream.

These are distinct from the per-table reference docs at `../` (e.g. `airports_handoff.md`), which are **evergreen** — they describe the current shape of a table and are regenerated whenever the schema changes. Coordination handoffs, by contrast, are **point-in-time contracts** that capture the state of a negotiation between tools at the moment the work was scoped.

## Versioning

Filenames carry an explicit version suffix: `_v1`, `_v2`, etc.

Example: `kiwi_integration_handoff_v1.md` → `kiwi_integration_handoff_v2.md` when the contract is renegotiated.

When a new version supersedes an older one, the older file stays in place — it is not deleted. The lifecycle marker (below) records its status.

## Lifecycle

Each doc moves through three states:

- **active** — work is in progress against this contract. The current source of truth for the workstream.
- **superseded** — a later version (`_v{n+1}`) has replaced it. The doc remains as a record of what was agreed before the change.
- **historical** — the work is complete. The doc is kept as a record of the decisions that were made and why.

Status should be reflected in the doc's header (e.g. a `**Status:**` line near the top) and updated when transitions happen.

## Why this folder exists

Cross-tool coordination decisions that live only in chat history disappear when the chat ends. Treverra is built by multiple Claude instances — Lovable for the codebase, Cowork for the Kiwi MCP enrichment skill — and those instances do not share memory. A contract that exists only in one session's context cannot be referenced by the other session, and cannot survive into future sessions of either.

Committing coordination artifacts to the repo solves this: both tools can read the canonical version, future sessions can audit what was agreed, and the contract becomes part of the same review trail as the code that implements it.

## See also

- `../README.md` — the table-handoff convention (per-table reference docs at the root of `/tooling-docs/`).
