# Operational runbook

How to diagnose production problems for Gallery backup. Pair with [Disaster recovery](./DISASTER_RECOVERY.md) when data or credentials are lost.

## Service map

| Check | Where |
| --- | --- |
| App up | `GET /login` returns 200 |
| Auth config | `GET /api/auth/status` JSON |
| Session | Signed-in `GET /` vs signed-out redirect |
| B2 list | Signed-in `/files` |
| B2 download | Signed-in preview or download URL |
| Auth DB | App logs: Turso / libSQL errors |
| Secrets present | Process environment on the host |

There is no dedicated health endpoint. `/api/auth/status` is the lightest application probe; it touches the auth database.

## Severity

| Level | Examples |
| --- | --- |
| SEV1 | Gallery publicly readable; B2 key leaked; auth DB destroyed with no backup; a leaked never-expiring share URL for sensitive media |
| SEV2 | Cannot sign in; cannot list or upload; Turso down |
| SEV3 | Previews slow; single upload failures; rate limit lockout of the owner |
| SEV4 | Cosmetic UI; one failed thumbnail |

## Common failures

### Push to `main` did not update production

1. Open the GitHub Actions **CI** run for that commit.
2. If audit, quality, or Playwright failed, production was left unchanged. Fix the failure and push again.
3. If checks passed and **Deploy production** failed, confirm `VERCEL_TOKEN`, `VERCEL_ORG_ID`, and `VERCEL_PROJECT_ID` exist in GitHub Actions secrets.
4. Confirm `vercel.json` on `main` still sets `git.deploymentEnabled` to `false`. Git pushes no longer deploy by themselves.

### Cannot open the site / 500 on every page

1. Confirm the process is running and TLS is valid.
2. Check host logs for `Missing environment variable` or `WebAuthn RP ID and origin must be configured`.
3. Production without `TURSO_DATABASE_URL` throws at auth config load.
4. Vercel with `file:` Turso URL throws the Vercel-specific error.

Fix the environment and restart. Do not disable auth to “get the site up”.

### Redirect loop or always sent to login

1. Production cookies are `__Host-gallery_session` and require HTTPS and `Path=/`.
2. Confirm the browser is on the same host as `WEBAUTHN_ORIGIN`.
3. If `AUTH_SESSION_SECRET` changed, existing cookies fail lookup; owner must sign in again.
4. Idle > 2 days or age > 7 days expires the session.

### Passkey sign-in fails

1. RP ID must equal the hostname. Origin must be exact (`https://host`, no trailing slash mismatch).
2. User verification is required; the device must offer Face ID / Touch ID / PIN.
3. `This gallery is not set up yet` means `passkeys` is empty — run setup, do not keep retrying login.
4. `Sign-in expired. Try again.` means the 5-minute challenge cookie or row is gone.
5. `Too many sign-in attempts` — wait 15 minutes or inspect `auth_attempts` for the owner IP. A shared NAT can lock the owner out if something else is failing auth.

### Setup cannot start

- `This gallery is already set up` — setup is one-shot after the first passkey.
- `Setup secret is incorrect` — compare with host secret; rate limit also applies.
- Lost setup secret **before** first passkey: set a new `AUTH_SETUP_SECRET`, redeploy, retry. After first passkey, setup stays closed.

### Lost one device

On another signed-in device, open Security and remove the lost device’s passkey. This also signs out every other device.

### Lost all passkeys

1. Use a recovery code on `/login` → lands on `/security`.
2. Add this device within 10 minutes. After that the app asks for an existing passkey; if you have none, sign out and use another recovery code.
3. Remove the lost passkeys. This asks for the passkey you just added.
4. Rotate recovery codes if the used code list is uncertain.

If recovery codes are also gone, see disaster recovery (controlled auth DB reset). Photos in B2 remain.

### Files page: “Could not load files”

The UI shows the B2 or session error string.

| Message | Action |
| --- | --- |
| `Missing environment variable: BLACKBLAZE_…` | Set B2 env, restart |
| `Could not authorize with Backblaze B2` | Key revoked, wrong secret, B2 outage |
| `Backblaze bucket ID is missing` | Set `BLACKBLAZE_BUCKET_ID` or use a bucket-restricted key |
| `Could not list files in Backblaze B2` | Capabilities, bucket ID, B2 incident |
| Sign-in redirect | Session invalid |

Check [status.backblaze.com](https://status.backblaze.com) and the B2 application key in the account console.

### Upload authorize succeeds, browser upload fails

1. Browser console: CSP `connect-src` must allow the B2 upload host.
2. Device offline or iOS backgrounded the tab — wake lock is best-effort.
3. Simple upload loads the whole file into an `ArrayBuffer`; very large “simple” files near 100 MiB can stress mobile memory. Files ≥ 100 MiB use parts.
4. SHA-1 or part errors: retry the queue item. Large failures should cancel the unfinished B2 file; if cancel fails, delete unfinished large files in B2.

### Upload complete returns verification errors

- `Uploaded file could not be verified` — B2 file id / name mismatch.
- `Uploaded file size did not match` — truncated upload.
- `Invalid file name` — client sent a key that does not match the dated pattern.

Retry the file. Do not relax key checks.

### Preview 401 / 404 / 502

- 401: session
- 404: object missing or wrong bucket
- 502: B2 download failed (token, network, B2)
- 400: unsafe `fileName`
- 416: the player asked for a byte range past the end of the file
- Video stays at 0:00: confirm preview `Range: bytes=0-` returns `206` with `Content-Range`, and `HEAD` finishes instead of hanging

### Share link unavailable

- Public `/s/<token>` shows “This share link is no longer available” when the token is unknown, expired, or turned off.
- A PIN-protected link shows a PIN form. Media returns 401 `PIN required` until unlock succeeds. Five failed PIN or anti-bot attempts from one IP on that share in an hour return 429. Wait, or from a trusted DB session delete that IP’s `share_pin_attempts` rows for the share.
- Confirm the owner still has the original URL. Creating a new link does not restore an old token. The PIN is shown only when the link is created.
- Media 404/502 follows the same B2 checks as preview.

### Rate limit (429)

Owner locked out after 8 failures / 15 minutes / IP. Wait, or from a trusted DB session delete that IP’s `auth_attempts` rows. Investigate whether the failures were the owner or an attacker.

## Incident procedures

### Suspected B2 application key leak

1. Create a new bucket-restricted key in B2.
2. Update host env; redeploy / restart.
3. Revoke the old key.
4. Review B2 access logs for unexpected downloads or deletes.
5. Objects remain in the bucket; rotate keys, do not empty the bucket unless compromise requires it.

### Suspected session or setup secret leak

1. Rotate `AUTH_SESSION_SECRET` (signs everyone out).
2. Rotate `AUTH_SETUP_SECRET` even if setup is already complete.
3. Owner signs in with passkey; “Sign out all devices”.
4. Rotate recovery codes.

### Recovery codes leaked

Signed-in owner: Security → Create new recovery codes. Old unused codes stop working.

### Unexpected objects in the bucket

Select the files in the gallery and delete them, or use the B2 console or B2 CLI. After an in-app delete, confirm the application key has delete capability if the request failed. Confirm the application key was not used outside the app.

### Auth database unavailable

Sign-in, sessions, and status fail. Uploads and listing require a session, so the gallery is down even if B2 is healthy. Restore Turso from backup or wait for Turso recovery. Do not point production at an empty database unless executing the auth reset procedure.

## Logs and evidence

- Host / Vercel function logs: missing env, B2 messages, Turso errors.
- Browser: WebAuthn and CSP errors.
- B2: account audit / download logs if enabled.
- Auth DB: `sessions`, `auth_attempts`, `passkeys.last_used_at`.

Do not paste application keys, session cookies, or recovery codes into tickets.

## After recovery

1. Owner signs in with passkey.
2. `/files` lists objects.
3. One test upload and preview.
4. Recovery codes stored if they were rotated.
5. Record the incident in the changelog if the product or config changed.
