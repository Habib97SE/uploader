# API documentation

All application APIs are same-origin Next.js route handlers. JSON error bodies use `{ "error": "<message>" }` unless noted.

Base URL in development: `http://localhost:3000`.

## Authentication model

The app is a **single-owner** gallery. There are no API keys for the owner UI.

| Mechanism | Where |
| --- | --- |
| Session cookie | `gallery_session` (dev) or `__Host-gallery_session` (production) |
| Challenge cookie | `gallery_challenge` / `__Host-gallery_challenge` |
| Setup cookie | `gallery_setup` / `__Host-gallery_setup` (random token after setup secret) |

Cookies are `HttpOnly`, `SameSite=Strict`, `Path=/`. Production cookies are `Secure`.

`proxy.ts` rejects requests that lack a session cookie, except `/login`, `/api/auth/*`, `/s/<token>`, `/api/shares/<token>/media`, `/api/shares/<token>/thumb`, and `/api/shares/<token>/unlock`. Handlers that mutate auth, upload, collection, or share state also call `assertSameOrigin`: `Origin` must be present and one of the configured `WEBAUTHN_ORIGIN` values.

Protected **non-auth** APIs also call `requireApiSession()`, which validates the session row, idle timeout (2 days), and absolute timeout (7 days).

### Passkey approval

Actions that change who can sign in need a new passkey signature. Send the request without one and the response is **403**:

```json
{
  "error": "Confirm it is you with a passkey.",
  "code": "confirmation_required",
  "options": { "challenge": "..." }
}
```

`options` is a WebAuthn `PublicKeyCredentialRequestOptionsJSON`. Sign it, then repeat the request with the `AuthenticationResponseJSON` in a `confirmation` field. The challenge lasts 5 minutes, works once, and is valid only for the same action, target, and session.

### Common status codes

| Status | Meaning |
| --- | --- |
| 400 | Validation or WebAuthn failure |
| 401 | Not signed in, bad secret, bad recovery code, failed assertion |
| 403 | Passkey approval required, or `Origin` not allowed on upload routes (`Invalid origin`) |
| 404 | Preview target missing in B2 |
| 410 | Legacy upload body endpoint |
| 429 | Too many failed auth attempts |
| 500 / 502 | Upstream B2 or unexpected server error |

Rate-limited auth routes: setup, login options/verify, recovery consume. Limit: 8 failures per IP in 15 minutes.

---

## Auth APIs

### `GET /api/auth/status`

Public (no session required).

**Response 200**

```json
{
  "configured": true,
  "signedIn": false,
  "setupAccess": false
}
```

- `configured`: at least one passkey exists
- `signedIn`: current session is valid
- `setupAccess`: setup cookie matches an unexpired token issued by the server

### `POST /api/auth/setup`

Unlock first-time registration. Fails if a passkey already exists.

**Body:** `{ "secret": "<AUTH_SETUP_SECRET>" }`

**200:** `{ "ok": true }` and sets the setup cookie (10 minutes).

**400:** gallery already set up  
**401:** incorrect secret  
**429:** rate limited

### `POST /api/auth/register/options`

Starts passkey registration.

- If no passkeys exist, setup cookie is required (`Setup is locked`).
- If passkeys exist, a session and [passkey approval](#passkey-approval) are required. A session started with a recovery code can add one passkey within 10 minutes without approval.

**200:** WebAuthn `PublicKeyCredentialCreationOptionsJSON` (`residentKey: required`, `userVerification: required`, `attestation: none`). Sets the challenge cookie.

### `POST /api/auth/register/verify`

**Body:** WebAuthn `RegistrationResponseJSON`. Setup access or the session is checked again here, and the challenge must have been issued to the same session.

**200:** `{ "ok": true, "recoveryCodes": ["XXXX-XXXX-XXXX", ...] | null }`

On **first** passkey: recovery codes are created, setup cookie cleared, session created. Later passkeys return `recoveryCodes: null`.

**400:** expired challenge or verification failure

### `POST /api/auth/login/options`

Requires the gallery to be configured.

**200:** WebAuthn `PublicKeyCredentialRequestOptionsJSON` with `allowCredentials` for stored passkeys. Sets the challenge cookie.

### `POST /api/auth/login/verify`

**Body:** WebAuthn `AuthenticationResponseJSON`

**200:** `{ "ok": true }` and sets the session cookie.

**401:** expired challenge, unknown passkey, or failed verification

### `POST /api/auth/recovery`

Two modes.

**Consume (sign-in fallback)** — no session required

```json
{ "code": "XXXX-XXXX-XXXX" }
```

**200:** `{ "ok": true }` and session cookie. Code is marked used.

**Rotate** — [passkey approval](#passkey-approval) required

```json
{ "rotate": true }
```

**200:** `{ "ok": true, "recoveryCodes": ["...", "..."] }`  
Unused old codes are deleted.

**401:** invalid code or not signed in (rotate)  
**429:** rate limited (consume path)

### `GET /api/auth/passkeys`

Session required.

**200**

```json
{
  "passkeys": [
    {
      "id": "<credential id>",
      "name": "iPhone",
      "createdAt": 1735123456789,
      "lastUsedAt": 1735123456789
    }
  ]
}
```

Public keys and counters are not returned.

### `DELETE /api/auth/passkeys`

Session and [passkey approval](#passkey-approval) required.

**Body:** `{ "id": "<credential id>" }`

**200:** `{ "ok": true }`. The passkey is deleted and every other session is signed out.

**400:** missing id  
**404:** unknown passkey  
**409:** it is the last passkey

### `GET /api/auth/sessions`

Session required. Lists sessions that still work.

**200:** `{ "sessions": [{ "id", "name", "createdAt", "lastSeenAt", "current" }] }`. `id` is the stored hash, which cannot be used to sign in.

### `DELETE /api/auth/sessions`

Session required. Signs out one device.

**Body:** `{ "id": "<session id>" }`

**200:** `{ "ok": true }`  
**400:** missing id  
**404:** already signed out

### `POST /api/auth/logout`

**Body:** `{}` or `{ "all": true }` (invalid JSON is treated as `{}`)

**200:** `{ "ok": true }`  
Clears the session cookie. `all: true` requires a session and deletes every session row.

**401:** `all: true` without a session

---

## Upload APIs

All upload routes except the 410 stub require a valid session. Mutating routes check origin.

Allowed media: an allowlisted photo or video content type (`lib/media.ts`; SVG is excluded). When the content type is empty, `b2/x-auto`, or `application/octet-stream`, the extension decides:  
`jpg jpeg png gif webp heic heif bmp tif tiff mov mp4 m4v webm`.

Limits:

- Max size: 10 GiB (`MAX_UPLOAD_BYTES`)
- Simple upload: size **strictly less than** 100 MiB
- Large upload part size: 10 MiB

Object key format: `YYYY-MM-DD/<epoch-ms>-<sanitizedFileName>` (UTC date at authorize time). Complete/preview/download reject keys that are empty, longer than 1024, start with `/`, or contain `..` or `\`. Complete also requires the dated key pattern.

### `POST /api/upload`

**410**

```json
{ "error": "Uploads now go directly to storage" }
```

### `POST /api/upload/authorize`

**Body**

```json
{
  "fileName": "IMG_1234.HEIC",
  "size": 2400112,
  "contentType": "image/heic",
  "lastModified": 1735120000000,
  "takenAt": 1735110000000
}
```

Empty `contentType` or `application/octet-stream` becomes `b2/x-auto`.

Capture time resolution: plausible `takenAt`, else plausible `lastModified`, else `Date.now()`.

**200 simple** (`size < 100 MiB`)

```json
{
  "mode": "simple",
  "objectKey": "2026-12-25/1735123456789-IMG_1234.HEIC",
  "contentType": "image/heic",
  "takenAt": 1735110000000,
  "uploadUrl": "https://pod-….backblaze.com/b2api/v3/b2_upload_file/…",
  "authorizationToken": "<short-lived B2 upload token>",
  "encodedFileName": "2026-12-25/1735123456789-IMG_1234.HEIC"
}
```

The browser POSTs the file to `uploadUrl` with:

| Header | Value |
| --- | --- |
| `Authorization` | `authorizationToken` |
| `X-Bz-File-Name` | `encodedFileName` (URI-encoded, `/` kept) |
| `Content-Type` | `contentType` |
| `X-Bz-Content-Sha1` | hex SHA-1 of the file |
| `X-Bz-Info-taken-at` | URI-encoded `takenAt` |

**200 large**

```json
{
  "mode": "large",
  "objectKey": "2026-12-25/1735123456789-clip.mov",
  "fileId": "<b2 unfinished large file id>",
  "contentType": "video/quicktime",
  "takenAt": 1735110000000,
  "partSize": 10485760
}
```

Large start already stores `taken-at` in B2 file info.

**400:** missing name, invalid size, too large, not media  
**401:** not signed in  
**403:** invalid origin

The simple-upload token is a B2 upload credential. It is returned only to an authenticated same-origin client. Treat it as a secret in transit; do not log it.

### `POST /api/upload/part`

**Body:** `{ "fileId": "<large file id>" }`

**200**

```json
{
  "uploadUrl": "https://…",
  "authorizationToken": "<part upload token>"
}
```

The browser POSTs each part with `X-Bz-Part-Number` (1-based) and `X-Bz-Content-Sha1`.

### `POST /api/upload/complete`

`maxDuration` is 60 seconds.

**Simple**

```json
{
  "mode": "simple",
  "objectKey": "2026-12-25/1735123456789-IMG_1234.HEIC",
  "fileId": "<b2 file id>",
  "size": 2400112
}
```

Server loads file info and requires `action === "upload"`, matching `fileName`, and matching `contentLength` when `size` is positive.

**Large**

```json
{
  "mode": "large",
  "objectKey": "2026-12-25/1735123456789-clip.mov",
  "fileId": "<unfinished large file id>",
  "size": 500000000,
  "partSha1Array": ["<40 hex chars>", "..."]
}
```

At least two part hashes are required. If finish fails but B2 already shows the finished object, complete still succeeds (idempotent finish).

**Cancel large**

```json
{ "mode": "cancel", "fileId": "<unfinished large file id>" }
```

**200:** `{ "ok": true }` or `{ "file": { "fileId", "fileName", "contentType", "contentLength", "uploadedAt" } }`

**400:** invalid key, missing ids, checksum format, verification mismatch

---

## Files API

### `GET /api/files/preview?fileName=<objectKey>`

Session required. `fileName` must pass `isSafeObjectKey`.

**200:** raw file body  
**206:** partial body when the request sends a single `Range: bytes=` value  
Headers: upstream `Content-Type` with `Content-Disposition: inline` for allowlisted photo/video types, otherwise `application/octet-stream` with `Content-Disposition: attachment`; `Cache-Control: private, no-store`; `Accept-Ranges: bytes`; `Content-Range` with the full object size on `206` responses. An open range such as `bytes=0-` is answered as `206` even when the bucket returns the whole object. `HEAD` reports the full object length.

`HEAD` is supported and returns the same headers with the full object length.

**400:** missing or unsafe name (`Missing file name`)  
**401:** not signed in  
**404:** B2 not found (`Could not open that file`)  
**416:** requested range cannot be satisfied  
**502:** other B2 download failure  
**500:** unexpected error message

### `GET /api/files/thumb?fileName=<objectKey>`

Session required. `fileName` must pass `isSafeObjectKey`. The stored object must be an allowlisted photo. The route downloads the original, resizes it to a JPEG whose longest edge is at most 480 pixels, and may reuse a short in-process cache.

**200:** JPEG body  
**304:** `If-None-Match` matches the thumbnail `ETag`  
Headers: `Content-Type: image/jpeg`; `Content-Disposition: inline`; `Cache-Control: private, max-age=86400`; `ETag`; `Vary: Cookie`

**400:** missing or unsafe name (`Missing file name`)  
**401:** not signed in  
**404:** B2 not found (`Could not open that file`)  
**413:** original photo is larger than 50 MiB (`Could not make a thumbnail`)  
**415:** file is not an allowlisted photo, or the image cannot be decoded (`Could not make a thumbnail`)  
**502:** other B2 download failure  
**500:** unexpected error message

### `GET /api/files/download?fileName=<objectKey>`

Session required. `fileName` must pass `isSafeObjectKey`. Repeat `fileName` to download several originals as a zip. At most 100 names.

**200:** raw file body, or a zip body when more than one name is given  
Headers: upstream `Content-Type` (or `application/octet-stream` when missing) for one file, or `application/zip` for several; `Content-Disposition: attachment` with the display file name or `gallery-backup.zip`; `Cache-Control: private, no-store`

**400:** missing or unsafe name (`Missing file name`), empty list, or more than 100 files  
**401:** not signed in  
**404:** B2 not found (`Could not open that file`)  
**502:** other B2 download failure  
**500:** unexpected error message

### `POST /api/files/delete`

Session and same-origin required. Body: `{ "fileNames": ["YYYY-MM-DD/timestamp-name.jpg"] }`. Each name must pass `isSafeObjectKey`. At most 100 names. Unknown keys that are already gone from the listing are skipped.

The handler lists the gallery, creates a 30-day trash record, and revokes matching active `file_shares` in one transaction. Originals and collection membership remain intact until scheduled purging. `deleted` counts newly trashed files. Repeating the request does not extend retention.

**200:** `{ "deleted": 1 }`  
**400:** invalid JSON, empty list, unsafe name, or more than 100 files  
**401:** not signed in  
**403:** invalid origin  
Storage listing or database failures return the handler error response; moving to trash does not delete media bytes.

Gallery pages list files on the server via `storage.listFiles()`; there is no public JSON list endpoint. Files, day, and collection pages accept optional query params `q` (name), `type` (`photo` or `video`), and `year` (four-digit capture year). Filtering happens in the page, not through a list API.

---

## Shares APIs

Creating, listing, and revoking shares require a session. Mutations also call `assertSameOrigin`. Public media and PIN unlock use the token in the path and do not require a session.

### `GET /api/shares?fileName=<objectKey>`

Session required. `fileName` must pass `isSafeObjectKey`. Optional `collectionId` lists links for that collection instead.

**200:** `{ "shares": [{ "id", "fileName", "collectionId", "createdAt", "expiresAt", "pinRequired", "lastOpenedAt", "openCount", "accesses" }] }` for active links on that file or collection. `fileName` is set for a file link; `collectionId` is set for a collection link. Tokens and PINs are not returned. Each access is `{ "openedAt", "ip", "device" }`.  
**400:** missing or unsafe name (`Missing file name`)  
**401:** not signed in  
**404:** unknown collection

### `POST /api/shares`

Body: `{ "fileName": "<objectKey>", "preset": "1d" | "7d" | "30d" | "1y" | "never" | "custom", "expiresAt"?: <unix ms>, "pin"?: "<4-8 digits>" }` or `{ "collectionId": "<id>", "preset": "...", "expiresAt"?: <unix ms>, "pin"?: "<4-8 digits>" }`  
`expiresAt` is required when `preset` is `custom` and must be in the future, within 10 years. Omit `pin` or send an empty value to leave the link unlocked. A collection link shows the collection’s current members; it does not copy files or open the rest of the gallery.

**201:** `{ "share": { "id", "fileName", "collectionId", "createdAt", "expiresAt", "pinRequired", "lastOpenedAt", "openCount", "accesses", "path" } }`  
`path` is `/s/<token>` and is shown once.

**400** invalid expiry, file name, collection id, or PIN · **401** not signed in · **403** invalid origin · **404** file not in the gallery or collection missing

### `DELETE /api/shares/[id]`

Turns the link off. **200:** `{ "ok": true }` · **401** not signed in · **403** invalid origin · **404** unknown id

### `POST /api/shares/[token]/unlock`

Public. Same-origin required. Body: `{ "pin": "<digits>", "challenge": "<signed challenge from the locked page>", "website": "" }`. `website` is a honeypot and must be empty. The challenge must be issued for that share, at least 400 ms old, and no older than 30 minutes.

**200:** `{ "ok": true }` and sets an HTTP-only unlock cookie for that share.  
**400:** missing or wrong PIN, failed anti-bot check, or the link does not need a PIN  
**403:** invalid origin  
**404:** unknown, expired, or revoked token  
**429:** 5 failed PIN or anti-bot attempts from that IP on that share in the last hour

### `GET /api/shares/[token]/media`

Public. Streams the shared object with the same inline/download and byte-range rules as preview. A PIN-protected share also requires the unlock cookie. A file link streams that one object. A collection link requires `fileName` and streams that object only when it is a current member of the shared collection.

**200:** raw file body  
**206:** partial body when the request sends a single `Range: bytes=` value  
Headers: same inline/download, `Cache-Control: private, no-store`, and range headers as preview, including `206` for open ranges and `HEAD` length.

`HEAD` is supported.

**401:** PIN required  
**404:** unknown, expired, or revoked token (`This share link is no longer available`), or missing B2 object  
**416:** requested range cannot be satisfied  
**502:** other B2 download failure  
**500:** unexpected error

### `GET /api/shares/[token]/thumb?fileName=<objectKey>`

Public. Returns a small JPEG for a photo the share is allowed to show. A file link may omit `fileName` or must match the shared object. A collection link requires `fileName` of a current member. A PIN-protected share also requires the unlock cookie.

**200:** JPEG body, `Cache-Control: private, no-store`  
**401:** PIN required  
**404:** unknown, expired, or revoked token, or the file is not part of that share  
**413 / 415:** thumbnail cannot be made

---

## Collections APIs

Session required. Mutations also call `assertSameOrigin`. Collection names are trimmed, 1–60 characters, unique without regard to case. `fileName` must pass `isSafeObjectKey` and, when adding, exist in the current B2 list.

### `GET /api/collections`

**200:** `{ "collections": [{ "id", "name", "itemCount", "coverFileName", "createdAt", "updatedAt" }] }`

Optional `fileName` query, repeated for a selection: `{ "collections": [{ "id", "name", "containsFile" }] }` for the add-to-collection modal. `containsFile` is true only when every requested file is already in that collection.

### `POST /api/collections`

Body: `{ "name": "Trip" }`  
**201:** `{ "collection": { ... } }`  
**400** invalid name · **409** duplicate name

### `GET /api/collections/[id]`

**200:** collection summary plus `fileNames` that still exist in B2  
**404:** unknown id

### `PATCH /api/collections/[id]`

Body: `{ "name": "Holiday" }` and/or `{ "coverFileName": "<objectKey>" | null }`  
**200:** updated collection · **404** unknown collection, or cover file is not a current member · **409** duplicate name

### `DELETE /api/collections/[id]`

Deletes the collection and membership rows, and turns off active collection share links. Does not delete B2 objects.  
**200:** `{ "ok": true }` · **404**

### `POST /api/collections/[id]/items`

Body: `{ "fileName": "<objectKey>" }` or `{ "fileNames": ["<objectKey>"] }`. At most 100 names.  
**200:** updated collection. Adding a file already in the collection is a no-op.  
**400** unsafe name, empty list, or more than 100 files · **404** collection or gallery file missing

### `DELETE /api/collections/[id]/items`

Body: `{ "fileName": "<objectKey>" }`  
**200:** updated collection · **404** unknown collection

---

## Page routes (HTML)

| Path | Auth | Notes |
| --- | --- | --- |
| `/login` | Public | Setup or sign-in UI |
| `/` | Session | Upload |
| `/files` | Session | Gallery and collection folders; optional `q`, `type`, `year` |
| `/files/day/[day]` | Session | `day` must be `MM-DD`; same filters |
| `/files/collections/[id]` | Session | One virtual collection; same filters |
| `/s/[token]` | Public token | View one shared file or collection; PIN form when the link requires one |
| `/security` | Session | Devices and recovery |

Unauthenticated HTML requests redirect to `/login`, except `/s/[token]`.

## Client conventions

Browser `fetch` calls use `credentials: "same-origin"` where specified (upload client). Auth UI uses default same-origin cookies. Failed JSON APIs are read with `readError()` looking for `error`.

## Reliability APIs

### `GET /api/files/trash`

Owner session required. Returns `{ files: [{ fileName, contentLength, deletedAt, purgeAfter, state }] }` with `private, no-store` caching.

### `POST /api/files/trash`

Owner session and same origin required. Body: `{ "fileName": "2024-06-15/1-holiday.jpg" }`. Restores an unexpired `trashed` entry; returns `{ "restored": 1 }`. Expired, purging, or missing entries return 409. Individual file links stay revoked; restored collection members reappear in shared collections.

### `POST /api/upload/resume`

Owner session and same origin required. Actions:

- `start`: `fileName`, `size`, `contentType`, `lastModified`, `takenAt`, and a 64-character hexadecimal `fingerprint`. Supports files from 100 MiB through 10 GiB. Returns `mode`, `sessionId`, `fileId`, `objectKey`, `contentType`, `takenAt`, `partSize`, and `parts`.
- `resume`: `sessionId` and `fingerprint`. Returns the target and current B2 `parts`, or `{ file }` if already complete.
- `part`: `sessionId`. Returns a fresh B2 upload-part URL and authorization token.
- `complete`: `sessionId`. Validates B2 part metadata and completes the upload. Returns `{ file }`. Repeated completion reconciles an already completed object.
- `cancel`: `sessionId`. Cancels unfinished parts and returns `{ ok: true }`, or `{ file }` if completion already succeeded.

Unknown sessions return 404, file-identity or part mismatches 409, expired/cancelled sessions 410, and unexpected upstream errors 500. Unsuccessful transfers retain their session for retry.

### `GET /api/internal/maintenance`

Requires `Authorization: Bearer <CRON_SECRET>` with a configured secret of at least 32 characters. Cookie authentication is not used. Returns `{ trash: { purged, failed }, uploads: { expired, failed } }`. Each queue is limited to 20 items per invocation. Returns 401 for a wrong token, 503 for missing configuration or failed maintenance, and 200 on success. Repeated invocations are safe. Production schedules it daily through `vercel.json`.
