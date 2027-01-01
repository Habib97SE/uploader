# Database documentation

Two stores are used:

1. **libSQL / SQLite (Turso)** — authentication and session state, plus virtual collection membership, optional collection covers, share-link hashes, optional share PINs, and share access logs.
2. **Backblaze B2** — photo and video objects plus capture timestamps.

There is no ORM. Versioned migrations live in `database/migrations.ts`; `schema_migrations` records their application. Run `npm run db:migrate` before production deployment. Development and tests migrate automatically; production only checks the schema version. See [Reliability](./RELIABILITY.md).

## Connection

| Environment | URL | Token |
| --- | --- | --- |
| Development default | `file:.data/auth.sqlite` | none |
| Tests | `file:` paths under `.data/` or a temp directory | none |
| Production | `TURSO_DATABASE_URL` (`libsql://…`) | `TURSO_AUTH_TOKEN` |

Rules in `getAuthConfig()`:

- Production requires `TURSO_DATABASE_URL`.
- If `VERCEL` is set, `file:` URLs are rejected.

Local file URLs create the parent directory if needed.

## Auth schema

All timestamps are Unix milliseconds (`INTEGER`). Booleans are `0` / `1`.

### `meta`

| Column | Type | Constraints |
| --- | --- | --- |
| `key` | TEXT | PRIMARY KEY |
| `value` | TEXT | NOT NULL |

Seeded row: `owner_user_id` → 16 random bytes, base64url. Used as the WebAuthn user handle. Single-owner model: there is no users table.

### `passkeys`

| Column | Type | Constraints |
| --- | --- | --- |
| `id` | TEXT | PRIMARY KEY (WebAuthn credential ID) |
| `public_key` | TEXT | NOT NULL (base64url COSE public key) |
| `counter` | INTEGER | NOT NULL (signature counter) |
| `transports` | TEXT | JSON array of authenticator transports, nullable |
| `device_type` | TEXT | `singleDevice` / `multiDevice` from verification |
| `backed_up` | INTEGER | NOT NULL DEFAULT 0 |
| `name` | TEXT | NOT NULL (derived from User-Agent: iPhone, iPad, Android, Mac, Windows, or “This device”) |
| `created_at` | INTEGER | NOT NULL |
| `last_used_at` | INTEGER | nullable |

No secondary indexes. Lookups are by primary key or full table scan (passkey counts stay small).

The UI can add, list, and remove passkeys. The last passkey cannot be removed, because an empty table reopens first-time setup.

### `sessions`

| Column | Type | Constraints |
| --- | --- | --- |
| `id_hash` | TEXT | PRIMARY KEY |
| `created_at` | INTEGER | NOT NULL |
| `expires_at` | INTEGER | NOT NULL (`created_at + 7 days`) |
| `last_seen_at` | INTEGER | NOT NULL |
| `user_agent` | TEXT | nullable |

`id_hash` is SHA-256 hex of `` `${AUTH_SESSION_SECRET}:${sessionId}` ``. The raw session ID exists only in the cookie.

Expiry rules (session deleted if any fail):

- `now > expires_at`
- `now - last_seen_at > 2 days`
- `now - created_at > 7 days`

`last_seen_at` is updated at most every 5 minutes.

Signing in again in the same browser replaces its row. Logout current: delete one row. Logout all: `DELETE FROM sessions`.

### `recovery_codes`

| Column | Type | Constraints |
| --- | --- | --- |
| `id` | TEXT | PRIMARY KEY |
| `code_hash` | TEXT | NOT NULL (`scrypt` salt:hash, base64url) |
| `used_at` | INTEGER | nullable |

First registration inserts **8** codes. Format shown to the owner: `XXXX-XXXX-XXXX` from alphabet `ABCDEFGHJKLMNPQRSTUVWXYZ23456789` (no I, O, 0, 1). Stored hash is of the normalized form (uppercase, non-alphanumerics stripped).

Rotate: `DELETE FROM recovery_codes`, then insert a new set. Consume: set `used_at` only where it is still null, so simultaneous requests cannot reuse a code. Verification scans unused rows and uses `timingSafeEqual` after scrypt.

### `challenges`

| Column | Type | Constraints |
| --- | --- | --- |
| `id` | TEXT | PRIMARY KEY |
| `kind` | TEXT | NOT NULL (what the row may be used for; see below) |
| `challenge` | TEXT | NOT NULL |
| `expires_at` | INTEGER | NOT NULL (now + 5 minutes) |

On save, expired rows are deleted. On consume, the row is deleted even if expired. The challenge ID is stored in the challenge cookie (5-minute max age). Challenges are single-use: one `DELETE ... RETURNING` statement reads and removes the row.

`kind` values:

| Kind | Use |
| --- | --- |
| `authentication` | Sign-in |
| `registration:first` | First passkey |
| `registration:confirmed:<session>` | Later passkey, after approval |
| `registration:recovery:<session>` | Later passkey, after a recovery sign-in |
| `confirm:<action>:<session>` | Passkey approval for one action |
| `recovery-grant:<session>` | Not a challenge: lets a recovery sign-in add one passkey within 10 minutes |
| `setup` | Not a challenge: setup access |

`<session>` is the session's `id_hash`.

`setup` rows record setup access: `id` is the SHA-256 of the setup cookie token, `challenge` is empty, and the row lasts 10 minutes. They are deleted once the first passkey is saved.

### `auth_attempts`

| Column | Type | Constraints |
| --- | --- | --- |
| `id` | TEXT | PRIMARY KEY |
| `ip` | TEXT | NOT NULL |
| `created_at` | INTEGER | NOT NULL |
| `success` | INTEGER | NOT NULL (0 or 1) |

On each check, rows older than 15 minutes are deleted. If an IP has **8 or more** `success = 0` rows in that window, auth is rejected. Successful attempts are recorded but do not reset the failure count by themselves.

No unique constraint on `ip`. Volume is bounded by cleanup.

## Collection schema

Virtual folders. B2 object keys are stored as membership; files themselves stay in the bucket ([ADR 0012](./adr/0012-collection-overlay.md)).

### `collections`

| Column | Type | Constraints |
| --- | --- | --- |
| `id` | TEXT | PRIMARY KEY |
| `name` | TEXT | NOT NULL |
| `name_key` | TEXT | NOT NULL UNIQUE (lowercase name) |
| `cover_file_name` | TEXT | nullable B2 object key chosen as the folder cover |
| `created_at` | INTEGER | NOT NULL |
| `updated_at` | INTEGER | NOT NULL |

Names are trimmed, 1–60 characters, unique without regard to case. When `cover_file_name` is set and that key is still a current member in B2, folder tiles use it. Otherwise the tile uses the most recently added remaining member. Existing databases add `cover_file_name` on startup if the column is missing.

### `collection_items`

| Column | Type | Constraints |
| --- | --- | --- |
| `collection_id` | TEXT | NOT NULL |
| `file_name` | TEXT | NOT NULL (B2 object key) |
| `file_id` | TEXT | nullable snapshot at add time |
| `added_at` | INTEGER | NOT NULL |

Primary key: `(collection_id, file_name)`. Index: `collection_items_file_name`.

Reads join `file_name` to `storage.listFiles()`. Keys missing from B2 are hidden. Deleting a collection deletes membership rows only. Moving originals to trash preserves membership and covers; scheduled permanent purging removes those references.

## Share schema

Capability URLs for one file or one collection. The raw token is never stored ([ADR 0013](./adr/0013-share-links.md), [ADR 0020](./adr/0020-collection-share-links.md)). An optional PIN is stored only as a scrypt hash ([ADR 0016](./adr/0016-share-pin-and-access-log.md)).

### `file_shares`

| Column | Type | Constraints |
| --- | --- | --- |
| `id` | TEXT | PRIMARY KEY |
| `token_hash` | TEXT | NOT NULL UNIQUE (SHA-256 hex of the URL token) |
| `file_name` | TEXT | NOT NULL (B2 object key) |
| `file_id` | TEXT | nullable snapshot at create time |
| `content_type` | TEXT | NOT NULL snapshot at create time |
| `created_at` | INTEGER | NOT NULL |
| `expires_at` | INTEGER | nullable (`NULL` means never) |
| `revoked_at` | INTEGER | nullable |
| `pin_hash` | TEXT | nullable scrypt hash; `NULL` means the link has no PIN |
| `last_opened_at` | INTEGER | nullable |
| `open_count` | INTEGER | NOT NULL DEFAULT 0 |

Index: `file_shares_file_name`.

A share is usable when `revoked_at` is null and `expires_at` is null or still in the future. A PIN-protected share also needs a valid unlock cookie. Turning a link off sets `revoked_at`. Deleting the original file also revokes active share rows for that key. Expired and revoked rows stay in the table; public reads ignore them.

Existing databases add `pin_hash`, `last_opened_at`, and `open_count` on startup if those columns are missing.

### `file_share_accesses`

| Column | Type | Constraints |
| --- | --- | --- |
| `id` | TEXT | PRIMARY KEY |
| `share_id` | TEXT | NOT NULL |
| `opened_at` | INTEGER | NOT NULL |
| `ip` | TEXT | nullable |
| `user_agent` | TEXT | nullable, truncated |

Index: `file_share_accesses_share` on `(share_id, opened_at)`.

A row is written when a visitor successfully opens `/s/<token>` (after the PIN, if one is set). Media range requests are not logged.

### `share_pin_attempts`

| Column | Type | Constraints |
| --- | --- | --- |
| `id` | TEXT | PRIMARY KEY |
| `share_id` | TEXT | NOT NULL |
| `ip` | TEXT | NOT NULL |
| `created_at` | INTEGER | NOT NULL |
| `success` | INTEGER | NOT NULL (0 or 1) |

Index: `share_pin_attempts_ip` on `(ip, created_at)`. Unlock counts failures for one share and IP.

On each check, rows older than 1 hour are deleted. Unlock is rejected after 5 failed attempts from one IP on that share in that window. A failed attempt is a wrong PIN, an empty PIN, a filled honeypot, or an invalid or too-new unlock challenge. A successful unlock is recorded and does not count toward the limit.

### `collection_shares`

| Column | Type | Constraints |
| --- | --- | --- |
| `id` | TEXT | PRIMARY KEY |
| `token_hash` | TEXT | NOT NULL UNIQUE (SHA-256 hex of the URL token) |
| `collection_id` | TEXT | NOT NULL |
| `created_at` | INTEGER | NOT NULL |
| `expires_at` | INTEGER | nullable (`NULL` means never) |
| `revoked_at` | INTEGER | nullable |
| `pin_hash` | TEXT | nullable scrypt hash; `NULL` means the link has no PIN |
| `last_opened_at` | INTEGER | nullable |
| `open_count` | INTEGER | NOT NULL DEFAULT 0 |

Index: `collection_shares_collection_id`.

A collection share uses the same expiry, PIN, unlock, and access-log rules as a file share. Opening `/s/<token>` lists the collection’s current members that still exist in B2. Media and thumbnails require `fileName` of a current member. Deleting the collection revokes active collection share rows. Access rows reuse `file_share_accesses`; PIN retries reuse `share_pin_attempts`.

## Relationships

There are no foreign keys. Logical relationships:

```text
meta.owner_user_id  →  WebAuthn user.id (not a SQL FK)
passkeys            →  owner (implicit; one gallery)
sessions            →  owner (implicit)
recovery_codes      →  owner (implicit)
challenges          →  browser cookie, not a user row
auth_attempts       →  client IP
collections         →  owner (implicit)
collection_items    →  collections.id and B2 object key (not a SQL FK)
file_shares         →  B2 object key (not a SQL FK)
collection_shares   →  collections.id (not a SQL FK)
file_share_accesses →  file_shares.id or collection_shares.id (not a SQL FK)
share_pin_attempts  →  file_shares.id or collection_shares.id (not a SQL FK)
```

SQLite PRIMARY KEY implies a unique index on each table’s key column. `share_pin_attempts_ip` supports the hourly per-IP unlock limit. For this single-owner workload the remaining tables are small. If `auth_attempts` grew without the TTL delete, an index on `(ip, created_at)` would be the next addition.

## B2 object layout

Objects are the gallery catalog.

**Key**

```text
{UTC YYYY-MM-DD}/{Date.now()}-{sanitizedOriginalName}
```

Sanitization: basename only, trim, strip C0 control characters. Empty name becomes `file`.

**Custom file info**

| Key | Value |
| --- | --- |
| `taken-at` | Milliseconds since epoch, decimal string |

Listing ignores:

- entries whose `action` is not `upload`
- missing `fileId` or `fileName`
- names ending in `/`

Sort key: `takenAt || uploadedAt`, descending. If `taken-at` is missing or implausible, `takenAt` is `0` and upload time is used.

Download URL pattern used by the server:

```text
{downloadUrl}/file/{bucketName}/{encodeB2FileName(objectKey)}
```

## Integrity rules enforced in application code

| Rule | Enforcement |
| --- | --- |
| Preview/download/delete/complete/share object keys cannot traverse paths | `isSafeObjectKey` |
| Share tokens never stored in plaintext | SHA-256 hash in `file_shares.token_hash` or `collection_shares.token_hash` |
| Share PINs never stored in plaintext | scrypt hash in `file_shares.pin_hash` or `collection_shares.pin_hash` |
| Complete keys must match dated upload pattern | `OBJECT_KEY` regex |
| Uploaded size must match authorize size (simple) | `b2_get_file_info` |
| Large finish name must match authorized key | complete handler |
| Session IDs never stored in plaintext | hash with `AUTH_SESSION_SECRET` |
| Recovery codes never stored in plaintext | scrypt |

## Local files (not production data)

| Path | Purpose |
| --- | --- |
| `.data/auth.sqlite` | Development auth, collections, and share-link DB |
| `.data/test-auth.sqlite` | Vitest default |
| `.data/e2e-auth.sqlite` | Playwright main suite |
| `.data/e2e-login.sqlite` | Playwright auth suite |
| `.data/e2e-error.sqlite` | Playwright files-error suite |

WAL/SHM siblings may appear next to SQLite files. `.data/` is gitignored.

## Backup implications

Losing the auth database does **not** delete photos. It does destroy passkeys, sessions, recovery hashes, collection membership, share links, PIN hashes, and share access logs. Restore procedure: [Disaster recovery](./DISASTER_RECOVERY.md).

## Reliability tables

`trash_files` stores object/version identity, basic display metadata, deletion and purge timestamps, state (`trashed` or `purging`), and retry status. `upload_sessions` stores durable multipart identity, sampled file fingerprint, expected size, part size, expiry, and state. `schema_migrations` records each numbered migration. These tables are included in encrypted database backups. See [Reliability](./RELIABILITY.md) for lifecycle and operational details.
