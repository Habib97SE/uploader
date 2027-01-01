# Disaster recovery plan

Two independent data planes must be recovered separately:

| Plane | System of record | If lost |
| --- | --- | --- |
| Media | Backblaze B2 bucket | Photos/videos are gone unless B2 versioning/replicas exist |
| Access | Turso / SQLite auth DB | Owner cannot sign in; media remains in B2 |
| Collections | Same Turso / SQLite DB | Folder membership is lost; media remains in B2 |
| Share links | Same Turso / SQLite DB | Existing share URLs stop working; media remains in B2 |

The Next.js build is disposable. Rebuild from git.

## Recovery objectives (personal deployment)

These are operational targets, not a vendor SLA.

| Objective | Target |
| --- | --- |
| RPO media | Last successful independently protected copy / replication |
| RPO auth | Last Turso backup / export the operator keeps |
| RTO app | Time to redeploy Next.js and restore env |
| RTO auth | Time to restore Turso or re-enroll passkeys |
| RTO media | Time to restore B2 objects from versioning or an offsite copy |

Because this is a single-owner app, the owner is the incident commander.

## What to back up

### 1. Backblaze B2 (critical)

- Keep the bucket **private**.
- Configure an independent protected media copy for permanent-deletion recovery. Version history helps with overwrites, but cannot undo deletion of that specific version. The app writes timestamp-based keys and permanently purges expired trash versions.
- Optional: B2 replication or periodic sync to a second bucket/account the owner controls.
- Record bucket ID, name, and which application key the app uses. Store keys in a password manager, not in git.

The app does not snapshot the bucket.

### 2. Auth database (critical for access)

**Turso (production):**

- Use Turso’s backup / point-in-time features if available on the plan.
- Periodically export:

```bash
turso db shell <database-name> ".dump" > auth-backup-$(date +%Y%m%d).sql
```

Store dumps encrypted, offline from the app host.

**Local SQLite (development only):**

```bash
cp .data/auth.sqlite ".data/auth-backup-$(date +%Y%m%d).sqlite"
```

Copy WAL files too if the process is running, or stop the app first.

Auth dumps contain passkey public keys, session hashes, recovery hashes, IPs, collection membership, share-token hashes, PIN hashes, and share access logs. Treat them as secrets.

### 3. Configuration and secrets

Keep a secure record of:

- `AUTH_SETUP_SECRET`, `AUTH_SESSION_SECRET`
- Turso URL and token
- B2 key ID and application key
- `WEBAUTHN_RP_ID` and `WEBAUTHN_ORIGIN`
- Recovery codes (offline paper or password manager)

Git is the backup for application source.

### 4. What not to rely on

- Vercel filesystem (ephemeral; `file:` DBs are rejected)
- Browser passkey alone with no second device and no recovery codes
- `.next/` build output

## Restore procedures

### A. App host lost, data intact

1. Redeploy from git with the same env. Push to `main` or run the CI workflow; see the Deployment guide.
2. Confirm WebAuthn origin still matches the hostname.
3. Owner signs in with an existing passkey.
4. Confirm `/files` lists B2 objects.

No database restore is needed if Turso and B2 survived.

### B. Auth database lost or corrupted, B2 intact

Symptoms: setup/login/status fail; B2 console still shows files.

**Preferred:** restore the latest Turso dump / PITR to a new or repaired database, point `TURSO_DATABASE_URL` at it, restart. Existing passkeys and unused recovery codes work if `AUTH_SESSION_SECRET` is unchanged. If the session secret changed, passkeys still work; old cookies do not.

**Last resort (no auth backup):** re-enroll the owner.

1. Take the site offline or accept that the gallery is unreachable.
2. Point the app at an **empty** Turso database and run `npm run db:migrate` before deployment.
3. Set a new `AUTH_SETUP_SECRET`. Keep B2 credentials unchanged.
4. Open `/login`, complete setup, save new recovery codes, add devices.
5. Confirm files still list. Media was never in the auth DB. Collections and share links from the lost database will not return unless a backup is restored.

Anyone who can reach `/login` during this window could try to claim the empty gallery if they learn the setup secret. Use a fresh secret and complete setup immediately.

Do **not** empty the B2 bucket as part of auth recovery.

### C. B2 application key compromised or revoked

1. Issue a new bucket-restricted key.
2. Update env, restart.
3. Revoke the old key.
4. Auth DB unchanged. Owner session still works.

### D. Media objects deleted or bucket lost

1. Stop uploads if the bucket is in a bad state.
2. Restore from B2 versioning, replication, or the offsite copy.
3. Keys must remain listable by the app (`action: upload`).
4. `taken-at` file info should be preserved; otherwise the gallery falls back to upload timestamps.

If the bucket is empty and no copy exists, the archive cannot be reconstructed from this application.

### E. Recovery codes and all passkeys lost, auth DB intact

Without codes or passkeys the owner cannot sign in. Options:

- Restore an older auth DB backup that still has unused recovery hashes **and** matching passkeys, or
- Perform the empty-DB re-enroll in procedure B (media stays in B2).

### F. Session secret rotated accidentally

Owner signs in again with a passkey. No DB restore required.

## Verification after restore

1. `GET /api/auth/status` → `configured: true`.
2. Passkey sign-in succeeds.
3. `/files` count matches the B2 console (approximately; listing skips folders).
4. One preview loads.
5. One new upload completes and appears in the gallery.
6. Recovery codes stored if they were reissued.

## Backup schedule (recommended)

| Item | Cadence |
| --- | --- |
| Turso dump or platform backup | Daily, plus before schema or secret changes |
| B2 replication / versioning check | Weekly |
| Recovery code storage check | After each rotation |
| Restore drill (auth dump → staging) | Quarterly |

This repository includes a daily encrypted database-backup workflow and an isolated restore-drill command. Configure secrets, monitor successful runs, retain independent copies, and complete a live restore drill using [Reliability](./RELIABILITY.md). Media protection still requires storage-account configuration.

## Application trash

Deleted files remain in a 30-day trash until scheduled purging. Restore them through Files → Open trash before expiry. This does not replace independent media protection. See [Reliability](./RELIABILITY.md) for exact semantics and failure recovery.
