# Changelog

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

### Added

- Search and filter the gallery by name, type (photos or videos), and capture year. The same controls apply on Files, day pages, and collection pages. Filters stay in the URL (`q`, `type`, `year`) and run against the B2 listing; there is still no SQL file catalog.
- Share links: the file menu opens a modal to choose an expiry (1 day, 7 days, 30 days, 1 year, never, or a custom date and time). Anyone with the URL can view that file until it expires or the owner turns the link off. The bucket stays private.
- Virtual collections: folder tiles on Files, a per-file menu to add media, and a collection page to view, rename, or delete a list without moving objects in B2.
- Remove a passkey from the Security page.
- See active sessions on the Security page and sign out any of them.
- GitHub Actions CI: dependency audit (fails on high/critical), lint, typecheck, Vitest, Playwright, and production build.
- Vercel preview and production deploys from Actions after those checks pass.
- Dependabot updates for npm and GitHub Actions.

### Changed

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
