# ADR 0012: Collection overlay metadata in Turso

- **Status:** Accepted (amended by [ADR 0019](./0019-collection-cover.md))
- **Date:** 2026-12-26
- **Amends:** [ADR 0004](./0004-libsql-auth-store.md), [ADR 0005](./0005-b2-file-catalog.md)

## Context

The owner wants named favorite lists that look like folders in the gallery. Creating real prefixes or copies in Backblaze B2 would duplicate objects, fight the existing key layout, and make deletes harder. A full SQL file catalog would also need sync after every upload or console change (ADR 0005).

## Decision

Keep B2 as the media catalog. Store only virtual collection names and membership in the same Turso / SQLite database used for auth:

- `collections` — id, display name, unique lowercase name key, timestamps
- `collection_items` — collection id plus B2 object key (`file_name`), optional `file_id` snapshot, `added_at`

Membership is an overlay. Listing a collection joins stored keys to `storage.listFiles()` and hides keys that are no longer in the bucket. Deleting a collection never deletes B2 objects. Object keys stay `YYYY-MM-DD/{timestamp}-{name}`.

SQL still does not store a full file table, thumbnails, or capture times.

## Consequences

- Turso is no longer auth-only. Losing the database loses passkeys, collection membership, and share links ([ADR 0013](./0013-share-links.md)); media in B2 remains.
- Collection reads still depend on a full B2 list until pagination exists.
- Console deletes leave orphan membership rows until the next list hides them. In-app gallery deletes remove matching membership rows.
- ADR 0004 and ADR 0005 remain in force for auth durability and B2 as the source of truth for files.
