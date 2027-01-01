# Changelog


## Unreleased — reliability

- Versioned transactional schema migrations, legacy adoption, and production schema checks.
- Recoverable 30-day trash, preserved collection membership, permanent file-share revocation, and retryable scheduled purging.
- Durable multipart sessions with IndexedDB checkpoints, B2 part reconciliation, bounded retries, and reload/resume support.
- Encrypted database export/restore, isolated restore drills, daily backup workflow, and documented media protection setup.

All notable product and technical changes to Gallery backup (`uploader`).

Format: newest first. Dates are commit dates from the repository history.

## Unreleased

### Security

- The setup cookie is a random server-issued token. Previously a forged cookie could claim a gallery that had no passkeys.
- Finishing a passkey registration checks setup access or the session again.
- "Sign out all devices" requires a session.
- SVG uploads are rejected, and previews display only known photo and video types.
- Adding or removing a passkey and rotating recovery codes each need a new passkey approval tied to that action and session.
- Sessions end after 2 idle days or 7 days in total (previously 14 and 30).
- Recovery codes and challenges cannot be reused by simultaneous requests.
- Requests from other websites no longer use up the owner's sign-in attempts.
- Scripts require a per-request nonce; API responses allow no scripts.
- Auth routes no longer return internal error messages.
- The bucket name is not sent before the session is checked.
- The CI build step no longer receives `VERCEL_TOKEN`.
- Share-link tokens are stored only as SHA-256 hashes. Public share pages and media require a valid, unexpired, unrevoked token.
- Share PINs are stored only as scrypt hashes. PIN unlock is rate-limited, and PIN-protected media requires an unlock cookie.
- PIN unlock now requires a signed challenge and an empty honeypot. Each IP may make 5 failed PIN or anti-bot attempts per share per hour.

### Changed

- Gallery checkboxes and grid menus appear when hovering a photo or video, with no chip background. A white outline and drop shadow keep them visible on light and dark media. Selected checkboxes stay visible. Touch devices keep the controls available.

### Fixed

- A signed-out visitor can open a collection share link. Resolving current members and share thumbnails no longer requires a gallery session.

### Added

- Collection cover picker. The owner can choose which photo or video appears on a folder tile. If that file leaves the collection, the tile falls back to the most recently added remaining file.
- Share a collection with one link. The owner creates a capability URL for a collection, with the same expiry, optional PIN, and access log as a file link. Visitors see the collection’s current members. The gallery and bucket stay private.
- Gallery tiles, On this day, and collection covers load small private thumbnails as they near the viewport. The lightbox still opens the original photo or video.
- Lightbox for gallery photos and videos. Opening a file stays on the gallery, with previous and next, keyboard arrows, and swipe. Closing returns to the same list, day, or collection.
- Bulk collection and download for selected gallery files. After selecting photos or videos, Collection adds them to an existing or new collection, and Download saves one original or a zip of several originals.
- Optional PIN on a share link, plus an access log. Creating a link can require a 4–8 digit PIN. Visitors unlock `/s/<token>` before the file is shown. The share dialog lists whether each active link was opened, when, and from which device and IP.
- Range-aware video preview. `/api/files/preview` and shared media honor `Range` requests, return `206` partial content with the full object size, and advertise `Accept-Ranges: bytes`, so a player can start, seek, and read duration without downloading the whole video through the app.
- Delete objects from the gallery. Each file has a checkbox in the top-left corner. Selecting one or more shows how many are selected, an X button that clears the selection, and a Delete action that removes those originals from B2 after confirmation. Collection membership and active share links for deleted files are cleaned up.
- Download original from the file menu. The owner gets the stored photo or video through `/api/files/download`, which requires a session and sends the file as an attachment.
- Grid view for the gallery. Icon buttons switch between the existing list and a thumbnail grid on Files, day pages, and collection pages. The choice stays in the URL (`view=grid`) and is kept when search or filters change.
- Search and filter the gallery by name, type (photos or videos), and capture year. The same controls apply on Files, day pages, and collection pages. Filters stay in the URL (`q`, `type`, `year`) and run against the B2 listing; there is still no SQL file catalog.
- Share links: the file menu opens a modal to choose an expiry (1 day, 7 days, 30 days, 1 year, never, or a custom date and time). Anyone with the URL can view that file until it expires or the owner turns the link off. The bucket stays private.
- Virtual collections: folder tiles on Files, a per-file menu to add media, and a collection page to view, rename, or delete a list without moving objects in B2.
- Remove a passkey from the Security page.
- See active sessions on the Security page and sign out any of them.
- GitHub Actions CI: dependency audit (fails on high/critical), lint, typecheck, Vitest, Playwright, and production build.
- Vercel preview and production deploys from Actions after those checks pass.
- Dependabot updates for npm and GitHub Actions.

### Changed

- Local `next dev` skips sign-in so gallery, upload, and share flows can be exercised without a production passkey. Production and Vercel still require a real session.
- Bucket access goes through a `BucketStorage` interface. Backblaze B2 is the current provider; a later store can be swapped in by constructing a different class with the same methods.
- Vercel Git auto-deploy is disabled. A failed CI run does not publish a new deployment.
- `npm run typecheck` runs `next typegen` first so `LayoutProps` exists on a clean checkout.

## [0.1.0] — 2026-12-25

### Changed

- Shared upload, files, and auth internals after the test push (`refactor: share upload, files, and auth internals`).

### Added

- Project documentation under `docs/` (overview, PRD, architecture, API, database, deployment, runbook, security, ADRs, developer guide, testing, disaster recovery, changelog, roadmap).
- Deployment docs describe Vercel Git integration as the release path; local lint and tests are the pre-push gate.

## [0.1.0] — 2026-12-25

### Added

- Playwright end-to-end coverage for navigation, upload, files, security, login recovery, and listing errors.
- Local-only `E2E_AUTH_BYPASS` for the main browser suite.
- Mock Backblaze B2 server for e2e listing and previews.

## [0.1.0] — 2026-12-24

### Added

- Unit and component tests for remaining modules, then a broader Vitest suite across auth, upload, files, B2 helpers, and routes.
- Multiple-file upload queue (concurrency 5), retry, and progress.
- Direct browser-to-B2 uploads (simple and large-file parts). Legacy `POST /api/upload` returns 410.
- Passkey setup and sign-in, recovery codes, session cookies, and security page.
- Gallery listing from B2, capture-date grouping, on-this-day, authenticated previews.
- Initial Next.js application and repository.

### Security

- `.env.production` added to `.gitignore`.

## Notes

- Package version remains `0.1.0`; git history is the source of truth until tagged releases exist.
- Document unreleased work under an **Unreleased** heading when the next change lands.
