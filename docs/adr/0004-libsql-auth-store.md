# ADR 0004: libSQL / Turso for auth state only

- **Status:** Accepted (amended by [ADR 0012](./0012-collection-overlay.md))
- **Date:** 2026-12-24

## Context

Sessions, challenges, passkeys, recovery hashes, and rate-limit rows need durable shared storage. Vercel instances cannot share a local SQLite file. Media does not belong in this database. Collection membership is a later overlay in the same store ([ADR 0012](./0012-collection-overlay.md)).

## Decision

Use `@libsql/client`. Development defaults to `file:.data/auth.sqlite`. Production uses Turso. On Vercel, `file:` URLs are rejected. Schema is created with `CREATE TABLE IF NOT EXISTS` at startup.

## Consequences

- Horizontal scale requires hosted Turso.
- There is no migration framework; schema changes must stay backward compatible or include a manual migrate step.
- Auth DB backup is independent of B2 backup.
