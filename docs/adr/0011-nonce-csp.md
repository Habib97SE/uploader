# ADR 0011: Nonce-based script policy

- **Status:** Accepted
- **Date:** 2026-12-26

## Context

The CSP allowed `'unsafe-inline'` and `'unsafe-eval'` scripts, so it would not have stopped injected script. Next.js emits inline scripts, which need either a nonce or `'unsafe-inline'`. A nonce must change on every request, so it cannot be part of a prerendered page.

## Decision

`proxy.ts` creates a nonce per request and sets the page CSP. The root layout exports `instant = false` and awaits `connection()`, so no page has a static shell. `cacheComponents` stays enabled. API responses, including stored files, get a separate policy that allows no scripts.

## Consequences

- Injected inline scripts do not run.
- Pages cannot be served from a static shell or CDN cache. Every page already depends on the session, apart from `/login`.
- Removing `connection()` from the root layout breaks pages in production, because their scripts lose the nonce.
- `'unsafe-eval'` remains in development for React's error overlay.
