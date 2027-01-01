# Backup, trash, and interrupted uploads

## Rollout

1. Take a database backup before migration. The export command supports the legacy schema.
2. Verify the backup with `npm run db:restore-drill -- /secure/path/database.bin`.
3. Run `npm run db:migrate` against the intended database. Fresh databases and legacy databases are supported; owner IDs and existing rows are preserved.
4. Deploy the application. Production requests only check the migration version; they do not create or alter tables. Development and tests migrate automatically.
5. Set `CRON_SECRET` in Vercel to a random secret of at least 32 characters. The daily cron calls `/api/internal/maintenance` at 03:00 UTC using Vercel's bearer header. It bypasses the cookie-presence proxy gate but validates its own secret before accessing storage or the DB.
6. Configure the backup workflow secrets described below and run the workflow manually once.
7. Complete the media protection and live restore drill below before treating this as the only archive.

CI runs database migrations after a successful Vercel build and before deployment. Preview and production must have separate databases and buckets. Serialize preview deployments sharing a database; migrations are additive, but old application versions intentionally reject newer schemas on startup. Rollback across schema versions requires a compatible application or a restored database.

For migration access, add `TURSO_DATABASE_URL` and a migration-capable `TURSO_AUTH_TOKEN` to each GitHub environment (`preview` and `production`). The migration step reads these secrets directly; Vercel's pulled environment file can contain `[SENSITIVE]` instead of retrievable secret values. Keep Vercel's secrets protected. See [deployment troubleshooting](./DEPLOYMENT.md#migration-fails-with-url_invalid-and-sensitive).

## Encrypted database backups

Generate a key once on a trusted machine:

```sh
node -e 'process.stdout.write(require("node:crypto").randomBytes(32).toString("base64") + "\n")'
```

Store it in a password manager and keep an offline recovery copy. Put it in `DATABASE_BACKUP_KEY` locally and in GitHub's production environment secrets. Never commit it, put it in tickets, or store the only copy alongside the backup.

```sh
npm run db:backup -- export /secure/path/database.bin
npm run db:restore-drill -- /secure/path/database.bin
```

Exports use a consistent read transaction and authenticated AES-256-GCM encryption. Files include schema, indexes, and all application tables: passkeys, recovery-code hashes, sessions, collections, shares, trash, upload sessions, and migration history. Exports are created with owner-only permissions and refuse to overwrite an existing file. They contain no media originals or environment secrets. Treat decrypted database contents as sensitive.

`.github/workflows/database-backup.yml` runs daily at 02:17 UTC and can also be dispatched manually. Configure these GitHub production environment secrets:

| Secret | Purpose |
| --- | --- |
| `TURSO_DATABASE_URL` | Production database URL |
| `TURSO_BACKUP_AUTH_TOKEN` | Dedicated read-only token for database exports |
| `DATABASE_BACKUP_KEY` | Base64-encoded random 32-byte encryption key |

Encrypted artifacts are retained for 30 days. Repository retention limits and production environment approval settings may affect execution. Enable workflow-failure notifications, check that daily artifacts arrive, download longer-lived copies to independent storage, and verify a restore at least quarterly. The encryption key must remain available for the full lifetime of every retained backup. Deleting the repository or losing GitHub access also affects these artifacts; they are not an independent media replica.

To restore permanently, provision a separate **empty** database and set `BACKUP_RESTORE_DATABASE_URL` and `BACKUP_RESTORE_AUTH_TOKEN`. The command refuses the configured source URL and also checks that the target has no user schema, inside a write transaction. Wrong keys, authentication failures, and interrupted restores cannot partially replace an existing database.

```sh
npm run db:backup -- restore /secure/path/database.bin
```

Then point `TURSO_DATABASE_URL` at that restored database, run `npm run db:migrate`, and deploy with the original session secret and WebAuthn origin. First isolate staging from production media and disable its maintenance cron. Upload-session records in an old backup can be stale; do not run cleanup against the live bucket during a restore drill. A restored older database can also contain share links revoked after the backup; revoke those before reopening public access.

The restore-drill command always uses a disposable local database, checks row counts and SQLite integrity, runs migrations, and deletes its temporary database. It proves logical restoration; it does not prove access to a hosted Turso database or the recoverability of media.

## Protecting media

Application trash protects against mistakes in the UI, not loss of the database, compromised storage credentials, or deletion through the B2 console. Configure an independent replica or protected copy through the storage account:

- Keep originals and `taken-at` metadata under the same object keys in the protected copy.
- Use separate credentials; the application key must not be able to delete protected copies or bypass their retention.
- Keep protected media for longer than the 30-day trash window. Do not automatically mirror source deletions into your only backup.
- Confirm retention and lifecycle settings in both source and destination.
- Restore disposable photos and a video from that copy, compare their bytes, and open the restored originals.

The application deletes specific B2 versions during purge. Ordinary object versioning alone does not undo a permanent version deletion. See [B2 deletion semantics](https://www.backblaze.com/apidocs/b2-delete-file-version). Account-level media replication and retention are not provisioned by this repository.

## Trash lifecycle

Delete moves a file into a 30-day trash record and atomically revokes its individual file links. The original, collection membership, and selected cover are preserved until purge. Gallery listing, original downloads, thumbnails, and public share checks exclude trashed items. The Trash page is linked from Files.

Restore is allowed until `purge_after`, only while the record is `trashed`. It restores the file's collection membership; it can therefore reappear in an already shared collection. Individual file links stay revoked. The UI explains this behavior.

The maintenance endpoint processes up to 20 expired files per invocation. It first marks a record `purging`, blocking restore, then removes the specific stored version. Collection membership, cover references, share revocations, and removal of the trash record are committed together. A storage failure or a DB failure after storage deletion leaves a durable `purging` record for retry. Already-missing B2 versions are treated as successfully deleted.

The 30 days are a minimum retention window; actual purging can happen later while the worker is disabled or processing a backlog. Check maintenance responses for `failed` counts and repeat authenticated invocations to drain larger backlogs. The endpoint returns 503 when work fails and never exposes provider errors or credentials. Timed-out invocations can safely be retried.

## Resumable uploads

Files of at least 100 MiB use server-side upload sessions. Each lasts 7 days and records its B2 upload ID, key, declared size, type, part size, and file fingerprint. Smaller uploads keep the existing direct upload path. The browser stores only checkpoint metadata in IndexedDB, never upload credentials or full videos. In browsers where IndexedDB is unavailable, retries work in the current tab but cannot be promised after a reload.

On resume, the browser checks a sampled fingerprint (name, size, last-modified time, first/last MiB), asks B2 for uploaded parts, and hashes every existing local part before skipping it. This is file matching for resumption, not archive-wide duplicate detection. Changed parts stop the resume. The server validates contiguous part numbers, lengths, and hashes from B2, then verifies the completed name and size before acknowledging success.

Transient part and completion failures retry twice with bounded exponential delay. API calls have a 30-second timeout; each part upload has a 10-minute timeout. Failed transfers retain their session. The owner can retry in the tab or reopen the page and select the same files through “Continue a backup.” Files must stay selected and the page must remain open; background uploads on iOS are not guaranteed. Completion responses can be reconciled after a connection loss without creating a duplicate upload.

Cancel on the interrupted-upload card explicitly cancels unfinished storage parts. Removing a failed large upload from the queue also cancels it. Expired and cancelled sessions are cleaned up in batches by maintenance; failed cleanup is retried. Completed records survive until the resume window ends so a lost completion response can be recovered. An upload-start response lost before the browser saves its checkpoint can leave an orphan session until expiry; check B2 unfinished-upload lifecycle rules as a second cleanup mechanism.

## Verification

- Unit/integration tests cover fresh/legacy migrations, rollback, restore round trips, damaged backups, nonempty restore refusal, trash visibility, retained membership, persistent revocations, and purge failure/retry behavior.
- Upload tests cover saved-part reconciliation, wrong-file rejection, transient failures, expiry cleanup, and a lost finish response.
- Browser tests cover trash and restore in Chrome and WebKit. A 100 MiB video test in desktop Chrome reloads the page mid-backup, reselects the same file, and checks that part 1 is uploaded only once. External storage is mocked.
- Before production rollout, use a disposable real B2 upload for an interrupted upload/resume smoke test; automated mocks do not prove the live service contract.
- Measure gallery latency with a realistic archive size before choosing the next performance change. Full-bucket listing and rendering remain; pagination/indexing and archive-wide deduplication are separate follow-up work.
