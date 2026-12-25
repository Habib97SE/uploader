# ADR 0006: Store capture time in B2 file info

- **Status:** Accepted
- **Date:** 2026-12-24

## Context

Upload time is a poor sort key for a photo library. iPhone files usually carry EXIF or media create dates. The catalog lives in B2 (ADR 0005), so capture time must live there too.

## Decision

The client reads EXIF (`DateTimeOriginal` and fallbacks) via `exifr`, then `lastModified`, then now. The timestamp is stored as B2 file info `taken-at` (milliseconds). Listing parses that field; implausible values are ignored (before 1990 or more than one day in the future).

Object key prefix remains the **UTC upload date**, which can differ from the local capture day shown in the UI.

## Consequences

- Gallery grouping can work without a SQL metadata table.
- Files uploaded before this field existed fall back to upload timestamp.
- Time zone: grouping uses the **server/runtime local** `Date` getters when rendering; operators should know the host TZ affects day boundaries.
