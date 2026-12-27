# ADR 0019: Collection cover picker

- **Status:** Accepted
- **Date:** 2026-12-27
- **Amends:** [ADR 0012](./0012-collection-overlay.md)

## Context

Folder tiles used the first matching collection member, ordered by when it was added. That file may not represent the trip or list. The owner needs to pick a cover without copying objects or creating a SQL file catalog.

## Decision

Keep collections as an overlay. Store an optional `cover_file_name` on `collections`:

- The owner sets the cover from the collection page, choosing a current member.
- Reads use that key when it is still a member and still in B2. Otherwise the tile falls back to the most recently added remaining member.
- Removing the cover file from the collection, or deleting that original from the gallery, clears the stored key.

SQL still does not store thumbnails or a file table.

## Consequences

- Folder tiles can show a chosen photo or video instead of the latest addition.
- A missing or removed cover never leaves a broken tile; listing still joins membership to the B2 catalog.
- ADR 0012 remains in force for virtual folders and B2 as the media catalog.
