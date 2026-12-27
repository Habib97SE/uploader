# ADR 0013: Capability share links

- **Status:** Accepted (amended by [ADR 0016](./0016-share-pin-and-access-log.md) and [ADR 0020](./0020-collection-share-links.md))
- **Date:** 2026-12-26
- **Amends:** [ADR 0004](./0004-libsql-auth-store.md), [ADR 0007](./0007-authenticated-preview-proxy.md)

## Context

The gallery is private. The owner wants a URL that another person can open to view one photo, video, or stored file without signing in. Making the B2 bucket public, or putting application keys in the browser, would expose the whole archive.

## Decision

Keep the bucket private. A share link is an unguessable capability token:

- The owner creates a link for one B2 object key and chooses an expiry: 1 day, 7 days, 30 days, 1 year, never, or a custom date and time.
- The server stores only a SHA-256 hash of the token, plus the object key, content type snapshot, timestamps, and optional expiry / revoke time.
- Anyone with `/s/<token>` can open a public viewer, unless the owner set an optional PIN ([ADR 0016](./0016-share-pin-and-access-log.md)). Media bytes stream through `/api/shares/<token>/media`, which checks the token and downloads from B2 with the server key. Shared video playback uses the same byte-range forwarding and length headers as owner previews.
- `/api/files/preview` stays session-only. Creating, listing, and revoking shares stays session-only and same-origin.

Expired, revoked, unknown, or malformed tokens all show the same unavailable state.

## Consequences

- Share bandwidth still flows through the app host, like authenticated previews.
- Turso now stores share hashes. Losing the database invalidates existing links; media in B2 remains.
- A leaked URL remains usable until it expires or the owner revokes it, unless the link also requires a PIN. Deleting the original file also revokes active share rows for that key.
- The request proxy must treat `/s/<token>`, `/api/shares/<token>/media`, and `/api/shares/<token>/unlock` as public, while leaving `POST /api/shares` and other gallery APIs behind the session gate.
