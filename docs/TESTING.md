# Testing documentation

The suite is meant to keep auth, upload authorization, gallery rendering, and the request gate stable without talking to production B2 or Turso.

## Strategy

| Layer | Tool | What it proves |
| --- | --- | --- |
| Unit | Vitest | Pure helpers, crypto, B2 key rules, taken-at parsing, rate limit, config |
| Component | Vitest + Testing Library | Login, security, upload queue, file list, pages |
| Route | Vitest | Status codes and bodies for auth, upload, preview, download, delete |
| Gate | Vitest | `proxy.ts` redirects and 401s |
| E2E | Playwright | Real browser navigation, cookies, upload UI, gallery, login recovery |

Production B2 is not used in automated tests. Unit tests stub `fetch`. Main Playwright uses a local mock B2. The files-error suite uses that mock with authorize rejected so listing fails.

## Commands

```bash
npm run test          # Vitest watch
npm run test:run      # Vitest once
npm run test:e2e      # all three Playwright configs, sequential
npm run test:e2e:ui   # Playwright UI, main config only
npm run lint
npm run typecheck
```

First Playwright run:

```bash
npx playwright install
```

Vitest include: `**/*.{test,spec}.{ts,tsx}` excluding `e2e/`.  
Environment: jsdom. Setup: `vitest.setup.ts` (jest-dom + Testing Library cleanup).

## Layout

```text
**/*.test.ts(x)          Colocated unit / component / route tests
e2e/*.spec.ts            Main browser suite (auth bypass on)
e2e/auth/login.spec.ts   Real session path (bypass off)
e2e/files-filter.spec.ts Gallery search and type/year filters
e2e/files-view.spec.ts   Gallery list and grid view toggle
e2e/files-delete.spec.ts Gallery bulk select, clear, and delete
e2e/files-bulk.spec.ts   Gallery bulk add to a collection and download
e2e/files-lightbox.spec.ts Gallery lightbox, next / previous, and close
e2e/shares.spec.ts       Owner creates a share link, optional PIN, and access log
e2e/collection-cover.spec.ts  Owner chooses a collection cover
e2e/collection-share.spec.ts  Owner shares a collection with one link
e2e/auth/shares.spec.ts  Signed-out visitor opens a share link or a shared collection
e2e/files-error.spec.ts  Listing failure
e2e/mock-b2.mjs          Fake authorize, list, download, delete
e2e/seed-auth.ts         Seeds login DB with a passkey + recovery code
e2e/global-setup.ts      Deletes e2e SQLite files
test/auth-env.ts         Isolated auth env for unit tests
test/auth-harness.ts     Temp SQLite + config
playwright.config.ts     Port 3100, mock B2 3199, bypass on
playwright.auth.config.ts    Port 3101, bypass off
playwright.error.config.ts   Port 3102, broken B2 authorize
```

Approximate coverage today: about 70 Vitest files and 10 Playwright specs (navigation, upload, files, filters, collections, shares, security, login, files-error). Counts change as tests are added; run the commands above rather than relying on a static number.

## What unit tests cover

- **Auth:** config (production / Vercel rules), crypto, sessions and expiry, HTTP helpers, WebAuthn flows, rate limit, DAL, e2e bypass flags
- **Upload:** authorize validation, simple vs large mode, complete verification, cancel, client queue concurrency, EXIF taken-at
- **Files:** grouping, on-this-day, search and filters, preview and range requests, thumbnails and viewport-gated tiles, download, zip download, and delete routes, bulk select, lightbox next / previous / swipe, load error
- **Collections:** name rules, membership overlay, chosen covers, collection APIs, bulk add, folder tiles, file menu
- **Shares:** expiry presets, hashed tokens, optional PIN unlock, anti-bot challenge, 5 failed PIN attempts per IP per share per hour, public media without a session, collection shares that only expose current members, access log after a successful open
- **Storage:** object keys, sanitization, B2 list mapping, auth cache retry
- **Proxy:** public login/auth/share paths, redirect, API 401, bypass disabled in production

## Playwright projects

### Main (`playwright.config.ts`)

- Browsers: Desktop Chrome, Pixel 5, iPhone 12
- `E2E_AUTH_BYPASS=1`
- Mock B2 serves a “today” file, `2024-06-15/1-holiday.jpg`, `2024-06-16/1-clip.mp4`, and per-project delete targets such as `2024-06-17/1-delete-desktop-chrome.jpg`
- Upload spec mocks `/api/upload/authorize` and the fake B2 upload URL in the browser; it also asserts non-media files are rejected
- Ignores `e2e/auth/` and `files-error.spec.ts`

### Auth (`playwright.auth.config.ts`)

- Desktop Chrome only, serial, one worker
- Bypass off (`AUTH_REQUIRED=1`)
- `seedLoginDatabase()` writes a recovery code `ABCD-EFGH-JK23`
- Covers signed-out redirect, preview and thumbnail 401, recovery sign-in, and opening a share link while signed out
- Starts mock B2 so share creation and public media can run without a real bucket

### Files error (`playwright.error.config.ts`)

- Bypass on
- Local mock B2 rejects authorize so listing fails
- Expects “Could not load files”

When `CI` is set, Playwright forbids `test.only`, retries twice, and uses the GitHub reporter. Local runs (`CI` unset) use the list reporter and no retries. GitHub Actions runs this suite on every pull request and `main` push. A failure blocks the Vercel deploy.

## Writing tests

- Colocate `*.test.ts(x)` next to the module.
- For auth server tests, snapshot and restore env with `test/auth-env.ts`.
- Do not hit the real network in Vitest.
- Prefer accessible queries (`getByRole`, `getByText`).
- E2E: wait for React hydration on file inputs (see `upload.spec.ts`) before `setInputFiles`.
- Name search writes `q` from the input value, including when WebKit fill updates the field without a React change event.
- Never enable `E2E_AUTH_BYPASS` in a production deployment test.

## Manual smoke (after deploy)

1. Signed-out `/` → `/login`.
2. Passkey or recovery sign-in.
3. Upload one photo; it appears on `/files`.
4. Search by name and filter by type or year on Files.
5. Opening a photo or video stays on the gallery in a lightbox. Previous, next, arrow keys, and swipe move through the listed files. Gallery tiles load thumbnail URLs, the lightbox still uses the original preview, a video preview can request a byte range, and Download original from the file menu saves the file.
6. Hover a thumbnail, select files with the checkbox, confirm the selected count, add them to a collection, download them, clear with X, and delete a disposable test file.
7. Choose a collection cover, create a share link for a file or a collection, open it signed out, confirm the access log, try an optional PIN, then turn the link off.
8. `/security` lists the device.
9. Sign out; preview, download, and delete URLs return 401.

## Gaps

- No automated test performs a real WebAuthn ceremony with a virtual authenticator.
- No load test for large multipart uploads.
- No contract test against live B2.
- Visual regression is screenshot-on-failure only.

## Reliability regression tests

See `database/*.test.ts`, `features/trash/server/trash.test.ts`, and `features/upload/server/resumable.test.ts` for migration, encrypted restore, trash/purge failures, and durable upload sessions. `e2e/files-delete.spec.ts` now restores the original from Trash on all three browser projects. `e2e/upload.spec.ts` includes a desktop Chrome 100 MiB interrupted-upload/reload test using real IndexedDB and mocked upload APIs. Run a real B2 smoke and live restore drill before rollout; local mocks do not validate production storage configuration.
