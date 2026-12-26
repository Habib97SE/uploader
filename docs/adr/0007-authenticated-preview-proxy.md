# ADR 0007: Authenticated preview proxy

- **Status:** Accepted (amended by [ADR 0013](./0013-share-links.md) and range-aware preview)
- **Date:** 2026-12-24

## Context

The bucket is private. Putting B2 download URLs or application keys in the browser would leak credentials or require public objects.

## Decision

`GET /api/files/preview?fileName=` requires a session, validates the object key, downloads from B2 with the server token, and streams the body with private cache headers. Preview also forwards a single `Range: bytes=` request, returns `206` with `Content-Range` for the full object size, and advertises `Accept-Ranges: bytes` so video players can seek and read duration. If the bucket answers an open range such as `bytes=0-` with the whole object, preview still returns `206`. `HEAD` reports the full object length and closes the connection so the player is not left waiting. `GET /api/files/download?fileName=` uses the same session, key check, and B2 download, and always returns the original as an attachment.

Public viewing of one file uses a separate capability URL ([ADR 0013](./0013-share-links.md)). That path still streams through the app and never exposes B2 credentials.

## Consequences

- Preview bandwidth flows through the app host.
- Preview still flows through the app host. Range forwarding lets a player fetch only the bytes it needs instead of the whole object.
- CSP can keep `img-src` / `media-src` on `'self'`.
