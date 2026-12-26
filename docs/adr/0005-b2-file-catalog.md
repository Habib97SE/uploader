# ADR 0005: B2 as the file catalog

- **Status:** Accepted (amended by [ADR 0012](./0012-collection-overlay.md), [ADR 0013](./0013-share-links.md), and gallery delete)
- **Date:** 2026-12-24

## Context

A second catalog in SQL would need sync with B2 after every upload, delete, or console change.

## Decision

`storage.listFiles()` is the gallery source of truth. The B2 provider pages `b2_list_file_names` and maps bucket fields into `StoredFile`. Object keys encode UTC upload date and a timestamp prefix; display grouping uses capture time instead.

## Consequences

- Listing cost grows with bucket size (1000 names per page).
- Deletes in the B2 console disappear from the gallery without app writes.
- The owner can delete B2 objects from the gallery. There is still no app-level rename. Virtual collections are an overlay ([ADR 0012](./0012-collection-overlay.md)), and share links store object keys plus token hashes ([ADR 0013](./0013-share-links.md)), not a second file catalog. Deleting an original also removes matching collection membership and revokes active share rows.
- B2 outages take down browse even if the app and Turso are healthy.
