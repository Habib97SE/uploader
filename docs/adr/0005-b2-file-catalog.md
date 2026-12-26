# ADR 0005: B2 as the file catalog

- **Status:** Accepted (amended by [ADR 0012](./0012-collection-overlay.md) and [ADR 0013](./0013-share-links.md))
- **Date:** 2026-12-24

## Context

A second catalog in SQL would need sync with B2 after every upload, delete, or console change.

## Decision

`listB2Files` is the gallery source of truth. The app pages `b2_list_file_names` and maps B2 fields into `StoredFile`. Object keys encode UTC upload date and a timestamp prefix; display grouping uses capture time instead.

## Consequences

- Listing cost grows with bucket size (1000 names per page).
- Deletes in the B2 console disappear from the gallery without app writes.
- There is no app-level delete or rename of B2 objects. Virtual collections are an overlay ([ADR 0012](./0012-collection-overlay.md)), and share links store object keys plus token hashes ([ADR 0013](./0013-share-links.md)), not a second file catalog.
- B2 outages take down browse even if the app and Turso are healthy.
