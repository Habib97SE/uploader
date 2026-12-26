# Product roadmap

Planned work after the current v0.1.0 gallery. Order is priority, not a calendar commitment. Items reflect gaps in the implemented product and the next useful steps for a private, single-owner archive. They are not a platform expansion.

Keep the current constraints unless a new ADR says otherwise: B2 stays the file catalog, Turso stays an overlay for auth, collections, and share hashes, and the gallery stays one owner.

## Now (stabilize operations)

| Item | Why |
| --- | --- |
| Turso backup schedule | Auth DB is not backed up by the app; losing it also drops collections and share links |
| B2 versioning or replica | Media DR depends on B2 configuration |
| Storage and listing health checks | A full-bucket list and silent B2 errors are the first signs the archive is getting hard to operate |

Production deploys go through GitHub Actions, then Vercel. A failed audit or test blocks the release.

## Next (owner safety)

| Item | Why |
| --- | --- |
| Trash with delayed permanent delete | A confirm-and-gone delete is easy to regret on a phone |
| Stricter trusted-proxy IP handling | Rate limit depends on forwarded headers |

## Later (library usability)

| Item | Why |
| --- | --- |
| Bulk select for collections and download | Adding many files to a collection or downloading them one by one is still slow |
| Lightbox with next / previous and swipe | Opening a file leaves the gallery and opens a new tab |
| Month, date-range, and sort controls | Search covers name, type, and year; browsing a long year still means scrolling |
| Jump to a date | The month rail helps, but there is no calendar or date picker |
| Collection cover picker | Folder tiles use the first matching file, which may not represent the collection |
| Recently uploaded | Capture-day grouping hides files that were backed up today but taken earlier |
| Upload from desktop folders with clearer HEIC handling | iPhone-first, desktop secondary |
| Skip files that are already in the bucket | Repeat iPhone backups re-upload the same originals; SHA-1 is already computed |
| Resume interrupted large uploads | A dropped connection currently restarts a multi-part upload |
| Time zone setting for day grouping | Grouping uses runtime local time |
| Pagination or incremental listing | Full-bucket list will slow down as the archive grows |
| Client-side HEIC preview on desktop | Some desktop browsers cannot show iPhone HEIC originals without a local decode |
| Installable home-screen app | Daily backup on iPhone is easier if the gallery opens like an app |
| Share a collection with one link | Sharing a trip today means creating one link per file; the bucket stays private |

## Not planned (unless the product scope changes)

- Multi-user accounts
- Public albums
- Native iOS background backup agent
- Replacing B2 with another object store (would be a new ADR)
- Server-side transcoding
- Maps or a location browser (capture GPS would also leak through share links)

## How this list changes

When an item ships, move it to [CHANGELOG.md](./CHANGELOG.md) and drop it here. New architectural choices get an ADR.
