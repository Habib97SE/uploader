# ADR 0009: Local-only e2e auth bypass

- **Status:** Accepted (amended by [ADR 0015](./0015-development-auth-bypass.md))
- **Date:** 2026-12-25

## Context

Playwright needs to exercise upload and gallery flows without a real authenticator. WebAuthn virtual authenticators are heavier than the rest of the suite. Login itself still needs a real session path.

## Decision

When `E2E_AUTH_BYPASS=1`, and only if not production and not on Vercel, `proxy.ts` and `getSession()` treat the request as signed in. The auth Playwright project leaves the bypass off and seeds a recovery code instead.

## Consequences

- Main e2e can cover gallery/upload without WebAuthn.
- A mis-set bypass flag in local production-like runs would be dangerous; production and Vercel hard-disable it.
- Bypass must never be documented as a support backdoor.
