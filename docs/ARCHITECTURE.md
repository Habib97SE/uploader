# Architecture

Gallery backup is a Next.js App Router application. The browser talks to same-origin APIs for auth, upload authorization, collections, share links, previews, original downloads, and deletes. Media bytes go from the browser to the active bucket provider (Backblaze B2 today). Auth state, virtual collection membership, share-link hashes, optional PIN hashes, and share access logs live in libSQL. The archive catalog stays in B2; SQL additionally stores lifecycle metadata for trash and unfinished uploads.

## Context

```text
┌─────────────┐     HTTPS      ┌──────────────────┐
│   Browser   │───────────────▶│  Next.js app     │
│ owner/guest │◀───────────────│  pages + APIs    │
└──────┬──────┘                └────────┬─────────┘
       │                                │
       │ direct upload                  │ libSQL
       ▼                                ▼
┌─────────────┐                ┌──────────────────┐
│ Backblaze B2│                │ Turso / SQLite   │
│  bucket     │                │ auth+collections │
│             │                │ + share hashes   │
└─────────────┘                └──────────────────┘
```

## Runtime components

### Edge gate (`proxy.ts`)

Next.js 16 request proxy runs before pages and APIs (except static assets). It checks for a session cookie (`gallery_session` or `__Host-gallery_session`). Missing cookie:

- pages except `/login` and `/s/<token>` → redirect `/login`
- `/api/*` (except `/api/auth/*`, `/api/shares/<token>/media`, `/api/shares/<token>/thumb`, and `/api/shares/<token>/unlock`) → `401 { error: "Sign in required" }`

`/login`, `/api/auth/*`, `/s/<token>`, `/api/shares/<token>/media`, `/api/shares/<token>/thumb`, and `/api/shares/<token>/unlock` always pass through. The proxy does **not** validate the session in the database; it only checks cookie presence. Server components and route handlers call `getSession()` / `requireSession()` for the real check.

Local development (`NODE_ENV=development`) and the e2e bypass (`E2E_AUTH_BYPASS=1`) are treated as signed in only when `VERCEL` is unset. Production always requires a real session. The auth Playwright project sets `AUTH_REQUIRED=1` so login can still be tested under `next dev` ([ADR 0015](./adr/0015-development-auth-bypass.md)).

### App Router (`app/`)

| Route | Role |
| --- | --- |
| `/` | Upload dashboard |
| `/files` | Gallery and collection folders; optional `q`, `type`, `year` filters and `view=grid` |
| `/files/day/[day]` | Same month-day across years (`MM-DD`); same filters and view |
| `/files/collections/[id]` | One virtual collection; same filters and view |
| `/s/[token]` | Public viewer for one shared file or collection |
| `/login` | Setup and sign-in |
| `/security` | Passkeys, recovery codes, sign-out |
| `/api/auth/*` | Auth JSON APIs |
| `/api/upload/*` | Upload authorize / part / complete |
| `/api/files/preview` | Authenticated B2 download proxy |
| `/api/files/thumb` | Authenticated JPEG thumbnail for gallery tiles |
| `/api/files/download` | Authenticated original-file download; several `fileName` values return a zip |
| `/api/files/delete` | Authenticated move to 30-day trash |
| `/files/trash` | Owner trash and restoration UI |
| `/api/files/trash` | Owner trash listing and restoration |
| `/api/upload/resume` | Durable multipart start, resume, part, complete, and cancel |
| `/api/internal/maintenance` | Bearer-secret protected purge and expired-upload cleanup |
| `/api/collections` | List or create collections |
| `/api/collections/[id]` | Read, rename, set a cover, or delete a collection |
| `/api/collections/[id]/items` | Add one or more files to a collection, or remove one file |
| `/api/shares` | List or create share links |
| `/api/shares/[id]` | Revoke a share link |
| `/api/shares/[token]/media` | Public token-gated B2 download proxy |
| `/api/shares/[token]/thumb` | Public token-gated JPEG thumbnail for a shared photo |
| `/api/shares/[token]/unlock` | Public PIN unlock for a share link |

Authenticated pages wrap data loaders in `RequireAuth`, which redirects to `/login` if the session is invalid.

`next.config.ts` enables `cacheComponents` and `partialPrefetching`. Session and B2 listing call `io()` so they are not treated as static cacheable work. The root layout awaits `connection()`, so every page is rendered per request; the CSP nonce depends on it ([ADR 0011](./adr/0011-nonce-csp.md)).

### Auth feature (`features/auth`)

- **WebAuthn:** registration and authentication challenges, 5-minute TTL, stored in `challenges` and bound to a challenge cookie.
- **Sessions:** random 32-byte ID in a cookie; SHA-256 of `AUTH_SESSION_SECRET:sessionId` stored in `sessions`.
- **Recovery:** scrypt-hashed one-time codes.
- **Rate limit:** failed auth attempts per IP in `auth_attempts`.
- **HTTP helpers:** same-origin check against `WEBAUTHN_ORIGIN`, JSON errors, client IP from `x-forwarded-for` / `x-real-ip`.

Config (`getAuthConfig`) enforces production requirements: RP ID, origin, session secrets, and a non-file Turso URL on Vercel.

### Upload feature (`features/upload`)

Client queue (`useUploadQueue`) accepts media, reads capture time, then:

1. `POST /api/upload/authorize` — session + origin; validates type and size; returns simple or large upload targets.
2. Browser POSTs bytes to B2 (simple: whole file; large: 10 MiB parts). SHA-1 is computed in the browser.
3. `POST /api/upload/complete` — server fetches B2 file info and checks name/size (or finishes a large file).
4. Files of at least 100 MiB use `/api/upload/resume` with a durable SQL upload session and IndexedDB checkpoints. Failures preserve uploaded parts. Resume reconciles B2 part metadata and local hashes. Explicit cancel and expiry cleanup remove unfinished uploads. The legacy direct-upload endpoints remain compatible with older clients.

`POST /api/upload` remains as a 410 stub so old clients cannot send file bodies through the app.

Server storage helpers live behind `BucketStorage` in `lib/storage/`. `BackblazeB2Storage` is the active provider. Account authorization is cached in process memory for 12 hours and refreshed on 401.

### Files feature (`features/files`)

`storage.listFiles()` pages `b2_list_file_names` (1000 per page), maps `fileInfo["taken-at"]`, and sorts newest capture first. Display helpers group by local date. Gallery search and filters (`q`, `type`, `year`) and the list or grid view (`view`) run on that in-memory listing; they do not add a SQL file catalog. Stats, “On this day”, and collection tiles stay on the full archive so overview cards do not change while the file list is filtered. Previews, thumbnails, and original downloads never expose B2 credentials; the routes download with the account token. Previews and original downloads stream the body with `Cache-Control: private, no-store`. Preview stays inline for allowlisted types and forwards byte-range requests so video playback can seek and read the file length; download always uses `Content-Disposition: attachment`. Gallery, On this day, and collection cover tiles request `/api/files/thumb` only as they near the viewport. That route resizes a stored photo to a small JPEG, keeps a short in-process cache, and sends `Cache-Control: private, max-age=86400`. Opening a gallery file shows the original preview in a lightbox on the same page, with previous, next, keyboard, and swipe through the files currently listed. Several selected originals download as a streamed zip of stored files. Gallery delete posts selected object keys to `/api/files/delete`; the server records a 30-day trash entry and revokes individual share links in one SQL transaction. Listing and media access exclude trashed keys. Restore preserves collections; scheduled purge deletes the stored B2 version and retries metadata cleanup on failure. The same selection can add those keys to a collection.

### Collections feature (`features/collections`)

Collections are virtual folders. Turso stores names, an optional cover object key, and B2 object keys. The Files page shows folder tiles; opening one lists member files that still exist in B2. Adding one file or a selection never creates a B2 prefix or copies the object ([ADR 0012](./adr/0012-collection-overlay.md), [ADR 0019](./adr/0019-collection-cover.md)).

### Shares feature (`features/shares`)

The owner creates a capability URL for one file or one collection, chooses when it expires, and may require a PIN. Turso stores the token hash, optional PIN hash, and access log. Visitors open `/s/<token>`; a PIN-protected link stays locked until `/api/shares/<token>/unlock` succeeds with the PIN, the signed challenge, and an empty honeypot. Failed PIN tests are limited to 5 per IP per share per hour. A collection link shows the collection’s current members and does not open the rest of the gallery. Media streams through `/api/shares/<token>/media` with the server B2 key; collection tiles use `/api/shares/<token>/thumb` ([ADR 0013](./adr/0013-share-links.md), [ADR 0016](./adr/0016-share-pin-and-access-log.md), [ADR 0017](./adr/0017-share-pin-anti-bot.md), [ADR 0020](./adr/0020-collection-share-links.md)).

### Shared libraries (`lib/`)

- `storage/` — `BucketStorage` interface, object-key rules, and the Backblaze B2 provider
- `media.ts` — image/video detection
- `taken-at.ts` — plausible timestamp parsing (not before 1990-01-01 UTC, not more than one day in the future)
- `bucket-name.ts` — header badge label from the active storage provider

## Request flows

### Sign-in

```text
Browser                App                         DB              Authenticator
  | POST /login/options |                           |                    |
  |-------------------->| save challenge            |                    |
  | options             |                           |                    |
  | startAuthentication |                           |------------------->|
  | POST /login/verify  | verify + create session   |                    |
  | Set-Cookie session  |                           |                    |
```

### Simple upload

```text
Browser                     App                         B2
  | authorize (name,size)    |                           |
  |------------------------->| b2_get_upload_url         |
  |                          |-------------------------->|
  | uploadUrl + token        |                           |
  | POST file bytes          |                           |
  |----------------------------------------------------->|
  | fileId                   |                           |
  | complete(fileId, key)    | b2_get_file_info          |
  |------------------------->|-------------------------->|
  | verified file            |                           |
```

### Preview

```text
Browser --GET /api/files/preview?fileName=... (+ Range)--> App --authorized GET (+ Range)--> B2
                                         200 or 206 body back to browser
```

### Thumbnail

```text
Browser --GET /api/files/thumb?fileName=...--> App --authorized GET--> B2
                                         small JPEG back to browser
```

### Download

```text
Browser --GET /api/files/download?fileName=...--> App --authorized GET--> B2
                                         attachment body back to browser
Browser --GET /api/files/download?fileName=...&fileName=...--> App --authorized GET each object--> B2
                                         zip attachment back to browser
```

### Share view

```text
Visitor --GET /s/<token>--> App looks up token hash
Visitor --POST /api/shares/<token>/unlock--> App checks challenge, honeypot, PIN hash, and the IP retry limit
Visitor --GET /api/shares/<token>/media (+ Range, optional fileName)--> App --authorized GET (+ Range)--> B2
                                         200 or 206 body back to visitor
Visitor --GET /api/shares/<token>/thumb?fileName=...--> App --authorized GET--> B2
                                         small JPEG back to visitor
```

## Data ownership

| Data | Store | Notes |
| --- | --- | --- |
| Photos and videos | B2 objects | Key prefix is UTC upload date |
| Capture time | B2 `fileInfo.taken-at` | Milliseconds since epoch, as string |
| Passkeys, sessions, recovery hashes, challenges, rate-limit rows | libSQL | See [Database](./DATABASE.md) |
| Collection names, optional cover keys, and membership | libSQL | Overlay on B2 object keys; not a file catalog |
| Share-link hashes, optional PIN hashes, expiry, and access log | libSQL | Capability tokens for one B2 object key or one collection |
| Secrets | Environment | Never written to the repo |

## Security boundaries

1. Proxy cookie gate, with public share pages, share media, and share thumbnails as the exception
2. Server session validation for owner pages and owner APIs
3. Share-token hash lookup for `/s/<token>`, `/api/shares/<token>/media`, and `/api/shares/<token>/thumb`, plus PIN unlock when the link requires one
4. Same-origin checks on mutating auth, upload, collection, share, and delete APIs
5. Object-key allowlist on preview, download, delete, share create, and complete
6. CSP restricting where the browser may upload
7. Private B2 bucket; downloads use the server application key

Details: [Security](./SECURITY.md).

## Process model

- Production runs on Vercel. GitHub Actions is the deploy gate. Local development uses `next dev`.
- In-memory B2 auth cache is per process; a 401 from B2 clears it.
- SQLite file mode is for local and tests only.
- Horizontal scale requires a shared Turso database so sessions, challenges, collections, and share hashes work on every instance.

## Related documents

- [API](./API.md)
- [Database](./DATABASE.md)
- [ADRs](./ADR.md)
- [Deployment](./DEPLOYMENT.md)

## Reliability operations

Production schema changes run through `npm run db:migrate` during deployment. Daily maintenance is bearer-secret authenticated; the proxy permits that route to reach its own authentication check. Encrypted database backups and restore drills run separately from the request path. See [Reliability](./RELIABILITY.md) for setup, limits, and independent media protection.
