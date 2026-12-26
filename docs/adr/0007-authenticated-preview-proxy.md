# ADR 0007: Authenticated preview proxy

- **Status:** Accepted (amended by [ADR 0013](./0013-share-links.md))
- **Date:** 2026-12-24

## Context

The bucket is private. Putting B2 download URLs or application keys in the browser would leak credentials or require public objects.

## Decision

`GET /api/files/preview?fileName=` requires a session, validates the object key, downloads from B2 with the server token, and streams the body with private cache headers.

Public viewing of one file uses a separate capability URL ([ADR 0013](./0013-share-links.md)). That path still streams through the app and never exposes B2 credentials.

## Consequences

- Preview bandwidth flows through the app host.
- Large video playback may be limited by host timeouts and lack of range-request forwarding (current handler streams the full B2 response).
- CSP can keep `img-src` / `media-src` on `'self'`.
