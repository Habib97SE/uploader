# Security documentation

Gallery backup is a private, single-owner archive. The security goal is: only the owner can list, upload, or create share links for objects in the B2 bucket, B2 credentials never ship to anonymous clients, and a visitor can view one file only with a valid share token.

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
| Share-link tokens | High (anyone with the URL can view that file until expiry or revoke) |
| Passkey public keys, counters | Medium |

## Trust boundaries

```text
Internet → TLS → Next.js proxy → session validation → handler
                                      ↓
                    Turso (auth + collections + share hashes)     B2 (media)
Browser ── direct upload token ──► B2 upload URL (short-lived)
```

The proxy only checks that a session cookie exists. Authorization is enforced again in server components (`requireSession`) and APIs (`requireApiSession` / `getSession`).

## Authentication

- **Passkeys (WebAuthn):** resident key required, user verification required, attestation `none`.
- **RP ID / origin:** must match the deployed site. Production refuses to start auth config if they are missing.
- **Setup:** first passkey requires `AUTH_SETUP_SECRET`, compared with `secretsMatch` (SHA-256 + `timingSafeEqual`). The setup cookie holds a random token whose hash is stored in `challenges`; it lasts 10 minutes. Setup access is checked again when the passkey is saved.
- **Sessions:** 32-byte random ID in an HTTP-only cookie. Server stores SHA-256(`AUTH_SESSION_SECRET:id`). Idle 2 days, absolute 7 days. The Security page lists active sessions and can sign out any of them.
- **Recovery codes:** 8 codes, scrypt with random salt, single use. Rotation replaces the whole set.
- **Passkey approval:** adding or removing a passkey and rotating recovery codes each need a new passkey signature. The challenge is tied to the action, its target, and the session, and works once. Exception: a recovery-code sign-in may add one passkey within 10 minutes, because the owner may have none left.
- **Errors:** auth routes return only messages raised as `AuthError`. Anything else is logged and replaced with a generic message.
- **No passwords** are stored.

E2E bypass (`E2E_AUTH_BYPASS=1`) creates a fake session. It is disabled when `NODE_ENV=production` or `VERCEL` is set.

## Authorization

There is one principal: the owner. Any valid session may:

- list and preview all objects in the configured bucket
- authorize uploads
- create, list, and turn off share links
- create and manage collections
- add and remove passkeys (passkey approval)
- rotate recovery codes (passkey approval)
- list sessions and sign them out
- sign out

There is no per-file ACL for the signed-in owner. Protecting the session is equivalent to protecting the archive.

The owner can mint a capability URL for one object. The raw token exists only in that URL. Turso stores a SHA-256 hash. Anyone with a valid, unexpired, unrevoked token can view that file. Listing the gallery still requires a session.

Unauthenticated access:

- HTML except `/login` and `/s/<token>` → `/login`
- APIs except `/api/auth/*` and `/api/shares/<token>/media` → 401
- Auth APIs remain reachable so setup and login can work
- Unknown, expired, revoked, or malformed share tokens return the same unavailable response

## Cookie flags

| Flag | Development | Production |
| --- | --- | --- |
| HttpOnly | yes | yes |
| SameSite | Strict | Strict |
| Secure | no | yes |
| Path | `/` | `/` |
| Name prefix | none | `__Host-` |

`SameSite=Strict` plus origin checks reduce CSRF. Mutating auth, upload, collection, and share handlers call `assertSameOrigin` and require a configured `Origin`.

## Transport and browser policy

`next.config.ts` sets the static headers and `proxy.ts` sets the CSP (`lib/csp.ts`):

- `X-Content-Type-Options: nosniff`
- `X-Frame-Options: DENY`
- `Referrer-Policy: no-referrer`
- `Permissions-Policy` disabling camera, microphone, geolocation
- Page CSP: default self; scripts need a per-request nonce; images/media self + blob/data; connect self + Backblaze hosts; `frame-ancestors 'none'`
- API CSP: `default-src 'none'`, no scripts at all, so a stored file cannot run code
- HSTS in production: 2 years, includeSubDomains, preload

Scripts do not allow `'unsafe-inline'`. `'unsafe-eval'` is added only in development. Styles still allow `'unsafe-inline'`. Nonces require every page to be rendered per request; see [ADR 0011](./adr/0011-nonce-csp.md).

Metadata sets `robots: noindex, nofollow`.

## Upload and preview controls

- Only allowlisted photo/video types are authorized (`lib/media.ts`). SVG is rejected because it can contain script.
- Previews display only allowlisted types. Anything else already in the bucket is sent as a download.
- Size capped at 10 GiB.
- Object keys generated server-side; complete checks the dated key pattern.
- Preview rejects path traversal (`..`, `\`, leading `/`, length).
- After simple upload, the server re-reads B2 file info (name, size, action).
- Large upload part hashes must be 40 hex characters.
- Direct upload tokens are returned only after session + origin checks. They authorize upload to B2, not download of the bucket.
- Legacy body upload is disabled (410).

Previews and shared media are `Cache-Control: private, no-store` so browsers and shared caches should not store them.

Share media uses the same object-key and inline-type rules as previews. Creating, listing, and revoking shares requires a session; mutations also check origin.

## Data protection

| Data | At rest | Notes |
| --- | --- | --- |
| Media | B2 bucket (private) | Enable B2 encryption / account controls as offered by Backblaze |
| Auth DB | Turso / SQLite | Contains public keys, session hashes, recovery hashes, IPs, collection membership, and share-token hashes |
| Recovery plaintext | Owner’s offline copy only | Shown once in the UI |
| Share tokens | Owner’s copied URL only | Database stores SHA-256 hashes |
| Secrets | Host environment | Gitignore covers `.env*` except `.env.example` |

Session IDs and recovery codes are not stored in plaintext. Passkey public keys are stored because verification requires them.

Auth attempt rows store client IP addresses for rate limiting (15-minute retention on check).

## Rate limiting and abuse

8 failed auth attempts per IP per 15 minutes on setup, login, register, and recovery consume. IP is taken from the first `X-Forwarded-For` hop or `X-Real-IP`. The reverse proxy must overwrite these headers; clients must not be able to spoof them.

Requests rejected for their origin do not count as failed attempts.

This is not a WAF. Pair with platform DDoS protection if the hostname is public.

## Secret handling

- `.env`, `.env.production`, and other `.env*` files are gitignored; `.env.example` is tracked and empty of secrets.
- Do not log B2 upload tokens, cookies, recovery codes, or share-link tokens.
- Use different auth secrets and a different B2 key for development and production. Keep local env files at mode `600`.
- In CI, only the `vercel pull` and `vercel deploy` steps receive `VERCEL_TOKEN`; the build step does not.
- Bucket key name in `.env.example` is unused; the secret that matters is `BLACKBLAZE_BUCKET_APPLICATION_KEY`.
- GitHub Actions stores `VERCEL_TOKEN`, `VERCEL_ORG_ID`, and `VERCEL_PROJECT_ID`. The token can create deployments; treat it like a production credential.

## Dependency audit

CI runs `npm audit --audit-level=high` on every pull request and `main` push. A high or critical advisory fails the workflow and skips the Vercel deploy. Dependabot opens weekly update PRs for npm packages and GitHub Actions.

## Known limitations

- Objects cannot be deleted in the UI.
- A stolen session can view, upload, and sign out devices until it expires (at most 7 days) or is signed out. It cannot change passkeys or recovery codes, except that a session stolen within 10 minutes of a recovery-code sign-in could add one passkey if the owner has not yet done so.
- Session cookies are not bound to a device, so malware on a signed-in device can still copy one.
- Proxy session check is cookie presence only (handlers still validate).
- In-memory B2 auth cache lives 12 hours per process.
- No audit log of uploads beyond B2’s own records.
- Single owner: compromise of any signed-in device is full compromise.
- A forwarded share URL remains usable until it expires or the owner turns it off.

## Secure deployment checklist

1. HTTPS only; production `NODE_ENV`.
2. Strong unique `AUTH_SETUP_SECRET` and `AUTH_SESSION_SECRET`. `AUTH_SETUP_SECRET` must be at least 16 characters.
3. Bucket-restricted B2 key, private bucket.
4. Hosted Turso with token; no `file:` DB on Vercel.
5. WebAuthn RP ID and origin match the public URL.
6. `E2E_AUTH_BYPASS` unset.
7. Recovery codes stored offline.
8. Second passkey on a backup device.
9. Confirm signed-out preview returns 401.
10. Confirm a share URL opens without a session and an expired or revoked URL does not.
11. Confirm GitHub Actions secrets are set and a red CI run does not deploy.

## Incident contacts

This is a personal deployment. Follow [Runbook](./RUNBOOK.md) for key rotation and lockout, and [Disaster recovery](./DISASTER_RECOVERY.md) for restore.
