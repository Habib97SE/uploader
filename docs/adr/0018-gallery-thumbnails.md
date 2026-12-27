# ADR 0018: Authenticated gallery thumbnails

- **Status:** Accepted
- **Date:** 2026-12-27
- **Amends:** [ADR 0007](./0007-authenticated-preview-proxy.md)

## Context

Gallery tiles used the original preview URL. Lazy loading only delayed that fetch, so a phone still downloaded full photos for offscreen and list tiles, and `Cache-Control: private, no-store` made every revisit fetch them again. The bucket stays private, so the browser cannot fetch B2 objects directly.

## Decision

`GET /api/files/thumb?fileName=` requires a session, validates the object key, downloads the stored photo, and returns a small JPEG. Gallery, On this day, and collection covers request that thumbnail only when the tile is near the viewport. The lightbox still loads `/api/files/preview` for the original. Thumbnail responses use `Cache-Control: private, max-age=86400` and a short in-process cache so a revisit does not rebuild the same JPEG. Video transcoding stays out of scope; gallery videos keep an icon until the lightbox opens.

## Consequences

- Tile bandwidth drops from original photos to small JPEGs.
- Thumbnail generation uses CPU on the app host. The first view of a photo still downloads the original from B2 to build the JPEG.
- The in-process cache is lost when the instance restarts; the browser cache still covers a short revisit.
- CSP can keep `img-src` on `'self'`.
