# ADR 0001: Next.js App Router as the application runtime

- **Status:** Accepted
- **Date:** 2026-12-24

## Context

The product is a small authenticated web UI plus a handful of JSON APIs. It needs server-side session checks, streaming file previews, and a mobile-friendly React UI. The repository started from `create-next-app`.

## Decision

Use Next.js 16 App Router with React Server Components for pages, route handlers for APIs, and `proxy.ts` as the request gate. Enable `cacheComponents` and keep session/B2 reads dynamic via `io()`.

## Consequences

- One deployable serves UI and API.
- Auth cookies and `server-only` modules stay on the server.
- Caching defaults must be treated carefully so gallery data is not statically reused across users or time.
- Production hosting is Vercel. Deploys are gated by GitHub Actions (ADR 0010).
