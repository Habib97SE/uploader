# ADR 0008: Feature-oriented source layout

- **Status:** Accepted
- **Date:** 2026-12-25

## Context

Upload, gallery, and auth each have UI, client helpers, and server logic. A refactor grouped shared internals after tests were added.

## Decision

- `app/` owns routes and composes features.
- `features/auth`, `features/upload`, `features/files`, `features/collections`, `features/shares` own domain UI and server code.
- `lib/` holds cross-feature B2, media, and time helpers.
- Feature `index.ts` files export UI entry points; `server.ts` re-exports server handlers where useful.
- Server modules import `server-only`.

## Consequences

- Route files stay thin.
- Tests can target feature modules without booting the full app.
- Cross-feature imports should go through public barrels or `lib/`, not deep UI internals.
