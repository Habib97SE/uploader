# Product roadmap

Planned work after the current v0.1.0 gallery. Order is priority, not a calendar commitment. Items reflect gaps in the implemented product, not speculative platform expansion.

## Now (stabilize operations)

| Item | Why |
| --- | --- |
| Add CI (lint, Vitest, build, Playwright) | Deployment guide currently has no in-repo pipeline |
| Documented production deploy on the chosen host | Repeatable releases |
| Turso backup schedule | Auth DB is not backed up by the app |
| B2 versioning or replica | Media DR depends on B2 configuration |

## Next (owner safety)

| Item | Why |
| --- | --- |
| Delete / revoke a passkey in the UI | A lost phone stays authorized until out-of-band DB edits |
| Delete objects from the gallery | Cleanup today requires the B2 console |
| Range-aware video preview | Current preview streams the full object through the app |
| Tighten CSP `script-src` | `'unsafe-inline'` / `'unsafe-eval'` remain |
| Stricter trusted-proxy IP handling | Rate limit depends on forwarded headers |

## Later (library usability)

| Item | Why |
| --- | --- |
| Search and filter (type, year, name) | Listing is browse-only |
| Download original | Preview is inline only |
| Upload from desktop folders with clearer HEIC handling | iPhone-first, desktop secondary |
| Time zone setting for day grouping | Grouping uses runtime local time |
| Pagination or incremental listing | Full-bucket list will slow down as the archive grows |

## Not planned (unless the product scope changes)

- Multi-user accounts and sharing links
- Public albums
- Native iOS background backup agent
- Replacing B2 with another object store (would be a new ADR)
- Server-side transcoding

## How this list changes

When an item ships, move it to [CHANGELOG.md](./CHANGELOG.md) and drop it here. New architectural choices get an ADR.
