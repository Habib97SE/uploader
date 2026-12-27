# ADR 0020: Collection capability share links

- **Status:** Accepted
- **Date:** 2026-12-27
- **Amends:** [ADR 0013](./0013-share-links.md)

## Context

Sharing a trip meant creating one capability URL per file. The owner wants one link for a collection. Making the bucket public, or publishing a searchable album, would expose more of the archive than the owner chose to share.

## Decision

Keep the bucket private. A collection share is the same kind of unguessable capability token as a file share:

- The owner creates a link for one collection and chooses the same expiry and optional PIN as a file link.
- Turso stores the token hash in `collection_shares`, plus the collection id, timestamps, and optional PIN hash. Access logs and PIN retries reuse the existing share tables.
- `/s/<token>` shows the collection’s current members that still exist in B2. Adding or removing files in the collection changes what the link shows. Deleting the collection revokes the link.
- Media streams through `/api/shares/<token>/media?fileName=` only when that key is a current member. Photo tiles use `/api/shares/<token>/thumb?fileName=` with the same membership check. Those reads use the session-free bucket helpers, because a visitor has a share token and no gallery session.
- The rest of the gallery stays behind the session gate. This is not a public album.

Expired, revoked, unknown, or malformed tokens all show the same unavailable state.

## Consequences

- One URL can show a trip without minting a link per file.
- A collection share stays live as membership changes, so a forwarded URL can reveal files added later until the link expires or is turned off.
- The request proxy must treat `/api/shares/<token>/thumb` as public, like share media.
- ADR 0013 remains in force for file shares, hashed tokens, and a private bucket.
