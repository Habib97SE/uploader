# Security documentation

Gallery backup is a private, single-owner archive. The security goal is: only the owner can list, upload, or preview objects in the B2 bucket, and B2 credentials never ship to anonymous clients.

## Assets

| Asset | Sensitivity |
| --- | --- |
| Photo and video originals | High (personal media) |
| B2 application key | Critical |
| `AUTH_SESSION_SECRET`, `AUTH_SETUP_SECRET` | Critical |
| Turso URL and token | High (auth DB) |
| Session cookies | High |
| Passkey private keys | High (remain on the authenticator) |
| Recovery codes | High (account takeover if unused) |
| Passkey public keys, counters | Medium |

## Trust boundaries

```text
Internet → TLS → Next.js proxy → session validation → handler
                                      ↓
                         Turso (auth)     B2 (media)
Browser ── direct upload token ──► B2 upload URL (short-lived)
```

The proxy only checks that a session cookie exists. Authorization is enforced again in server components (`requireSession`) and APIs (`requireApiSession` / `getSession`).

## Authentication

- **Passkeys (WebAuthn):** resident key required, user verification required, attestation `none`.
- **RP ID / origin:** must match the deployed site. Production refuses to start auth config if they are missing.
- **Setup:** first passkey requires `AUTH_SETUP_SECRET`, compared with `secretsMatch` (SHA-256 + `timingSafeEqual`). Setup cookie lasts 10 minutes.
- **Sessions:** 32-byte random ID in an HTTP-only cookie. Server stores SHA-256(`AUTH_SESSION_SECRET:id`). Idle 14 days, absolute 30 days.
- **Recovery codes:** 8 codes, scrypt with random salt, single use. Rotation replaces the whole set.
- **No passwords** are stored.

E2E bypass (`E2E_AUTH_BYPASS=1`) creates a fake session. It is disabled when `NODE_ENV=production` or `VERCEL` is set.

## Authorization

There is one principal: the owner. Any valid session may:

- list and preview all objects in the configured bucket
- authorize uploads
- add passkeys
- rotate recovery codes
- sign out

There is no per-file ACL. Protecting the session is equivalent to protecting the archive.

Unauthenticated access:

- HTML → `/login`
- APIs except `/api/auth/*` → 401
- Auth APIs remain reachable so setup and login can work

## Cookie flags

| Flag | Development | Production |
| --- | --- | --- |
| HttpOnly | yes | yes |
| SameSite | Strict | Strict |
| Secure | no | yes |
| Path | `/` | `/` |
| Name prefix | none | `__Host-` |

`SameSite=Strict` plus origin checks reduce CSRF. Mutating auth and upload handlers call `assertSameOrigin` when `Origin` is present.

## Transport and browser policy

`next.config.ts` sets:

- `X-Content-Type-Options: nosniff`
- `X-Frame-Options: DENY`
- `Referrer-Policy: no-referrer`
- `Permissions-Policy` disabling camera, microphone, geolocation
- CSP: default self; images/media self + blob/data; connect self + Backblaze hosts; `frame-ancestors 'none'`
- HSTS in production: 2 years, includeSubDomains, preload

CSP currently allows `'unsafe-inline'` and `'unsafe-eval'` for scripts (Next.js development ergonomics). Tightening script CSP is a future hardening item.

Metadata sets `robots: noindex, nofollow`.

## Upload and preview controls

- Only photo/video types are authorized.
- Size capped at 10 GiB.
- Object keys generated server-side; complete checks the dated key pattern.
- Preview rejects path traversal (`..`, `\`, leading `/`, length).
- After simple upload, the server re-reads B2 file info (name, size, action).
- Large upload part hashes must be 40 hex characters.
- Direct upload tokens are returned only after session + origin checks. They authorize upload to B2, not download of the bucket.
- Legacy body upload is disabled (410).

Previews are `Cache-Control: private` so shared caches should not store them.

## Data protection

| Data | At rest | Notes |
| --- | --- | --- |
| Media | B2 bucket (private) | Enable B2 encryption / account controls as offered by Backblaze |
| Auth DB | Turso / SQLite | Contains public keys, session hashes, recovery hashes, IPs |
| Recovery plaintext | Owner’s offline copy only | Shown once in the UI |
| Secrets | Host environment | Gitignore covers `.env*` except `.env.example` |

Session IDs and recovery codes are not stored in plaintext. Passkey public keys are stored because verification requires them.

Auth attempt rows store client IP addresses for rate limiting (15-minute retention on check).

## Rate limiting and abuse

8 failed auth attempts per IP per 15 minutes on setup, login, and recovery consume. IP is taken from the first `X-Forwarded-For` hop or `X-Real-IP`. The reverse proxy must overwrite these headers; clients must not be able to spoof them.

This is not a WAF. Pair with platform DDoS protection if the hostname is public.

## Secret handling

- `.env`, `.env.production`, and other `.env*` files are gitignored; `.env.example` is tracked and empty of secrets.
- Do not log B2 upload tokens, cookies, or recovery codes.
- Bucket key name in `.env.example` is unused; the secret that matters is `BLACKBLAZE_BUCKET_APPLICATION_KEY`.
- GitHub Actions stores `VERCEL_TOKEN`, `VERCEL_ORG_ID`, and `VERCEL_PROJECT_ID`. The token can create deployments; treat it like a production credential.

## Dependency audit

CI runs `npm audit --audit-level=high` on every pull request and `main` push. A high or critical advisory fails the workflow and skips the Vercel deploy. Dependabot opens weekly update PRs for npm packages and GitHub Actions.

## Known limitations

- Passkeys cannot be revoked in the UI. A lost device remains a valid authenticator until the auth DB is edited or the device’s credential is removed from the platform keychain **and** the server row is deleted out of band.
- Objects cannot be deleted in the UI.
- CSP script policy is permissive.
- Proxy session check is cookie presence only (handlers still validate).
- In-memory B2 auth cache lives 12 hours per process.
- No audit log of uploads beyond B2’s own records.
- Single owner: compromise of any signed-in device is full compromise.

## Secure deployment checklist

1. HTTPS only; production `NODE_ENV`.
2. Strong unique `AUTH_SETUP_SECRET` and `AUTH_SESSION_SECRET`.
3. Bucket-restricted B2 key, private bucket.
4. Hosted Turso with token; no `file:` DB on Vercel.
5. WebAuthn RP ID and origin match the public URL.
6. `E2E_AUTH_BYPASS` unset.
7. Recovery codes stored offline.
8. Second passkey on a backup device.
9. Confirm signed-out preview returns 401.
10. Confirm GitHub Actions secrets are set and a red CI run does not deploy.

## Incident contacts

This is a personal deployment. Follow [Runbook](./RUNBOOK.md) for key rotation and lockout, and [Disaster recovery](./DISASTER_RECOVERY.md) for restore.
