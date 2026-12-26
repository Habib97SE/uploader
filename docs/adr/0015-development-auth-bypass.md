# ADR 0015: Skip auth during local development

- **Status:** Accepted
- **Date:** 2026-12-26
- **Amends:** [ADR 0009](./0009-e2e-auth-bypass.md)

## Context

Passkeys are bound to the production RP ID and origin (`drive.habibdev.se`). Local `next dev` runs on another host, so the owner cannot sign in and cannot exercise gallery, upload, or share flows. ADR 0009 already allowed a local-only fake session for Playwright.

## Decision

When `NODE_ENV=development`, and only if `VERCEL` is unset, `proxy.ts` and `getSession()` treat the request as signed in. Production and Vercel still require a real session.

The auth Playwright project sets `AUTH_REQUIRED=1` so login, signed-out redirects, and recovery codes can still be tested under `next dev`. `E2E_AUTH_BYPASS=1` remains available for non-development test processes.

## Consequences

- Local feature work does not need a passkey or recovery code.
- A development server must never be exposed as a public deployment.
- Auth e2e stays honest by forcing `AUTH_REQUIRED=1`.
