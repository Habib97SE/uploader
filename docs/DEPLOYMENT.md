# Deployment guide

This repository does **not** currently ship a CI workflow, Dockerfile, or `vercel.json`. The application is a standard Next.js 16 Node server. Production configuration in code assumes HTTPS and, on Vercel, a hosted Turso database.

## Infrastructure

| Component | Role | Production expectation |
| --- | --- | --- |
| Next.js app | UI + APIs | Vercel or any Node host that can run `next start` |
| Turso (libSQL) | Auth DB | Hosted database; required on Vercel |
| Backblaze B2 | Private media bucket | Application key scoped to one bucket |
| DNS + TLS | Public hostname | Must match WebAuthn RP ID and origin |

The app is a single-owner personal deployment. Treat the hostname, B2 key, Turso token, and auth secrets as production credentials.

## Build

```bash
npm ci
npm run lint
npm run test:run
npm run build
```

Playwright is optional in CI if browsers are installed:

```bash
npx playwright install --with-deps
npm run test:e2e
```

`next build` needs the same auth and B2 environment variables the server needs at runtime if any route is evaluated during build. Prefer injecting secrets at runtime on the host.

Start:

```bash
npm run start
```

Default port is 3000. Put TLS on a reverse proxy or the platform edge.

## Environment (production)

Set these on the host. Never bake them into the image or commit them.

```text
NODE_ENV=production

BLACKBLAZE_BUCKET_KEY_ID=
BLACKBLAZE_BUCKET_APPLICATION_KEY=
BLACKBLAZE_BUCKET_ID=
BLACKBLAZE_BUCKET_NAME=

AUTH_SETUP_SECRET=
AUTH_SESSION_SECRET=

WEBAUTHN_RP_ID=gallery.example.com
WEBAUTHN_RP_NAME=Gallery backup
WEBAUTHN_ORIGIN=https://gallery.example.com

TURSO_DATABASE_URL=libsql://<db-name>-<org>.turso.io
TURSO_AUTH_TOKEN=
```

Notes:

- `WEBAUTHN_ORIGIN` may be a comma-separated list if the app is served on more than one exact origin.
- `WEBAUTHN_RP_ID` is the registrable host (`gallery.example.com`), not a full URL.
- Changing RP ID or origin invalidates existing passkeys for that site.
- Rotating `AUTH_SESSION_SECRET` invalidates all sessions (hashes no longer match).
- `E2E_AUTH_BYPASS` must be unset. The bypass is ignored in production and on Vercel, but it should still be absent.
- `BLACKBLAZE_AUTHORIZE_URL` is for tests; leave it unset in production.

Generate secrets:

```bash
openssl rand -base64 32
```

## Vercel

1. Import `Habib97SE/uploader`.
2. Framework: Next.js. Build command `npm run build`. Output: default.
3. Add the environment variables above for Production (and Preview if previews should talk to real B2/Turso).
4. Create a Turso database and set `TURSO_DATABASE_URL` + `TURSO_AUTH_TOKEN`. A `file:` URL throws: `Vercel auth storage must use a hosted Turso database`.
5. Attach the production domain, then set WebAuthn RP ID and origin to that domain.
6. Deploy. Open `/login` and complete setup with `AUTH_SETUP_SECRET`.

Preview deployments need their own origin in `WEBAUTHN_ORIGIN` if passkeys must work there. Often previews should use a separate Turso database so they cannot share production sessions.

Vercel sets `VERCEL=1`, which also disables the e2e auth bypass.

## Self-hosted Node

1. Provision a VM or container with Node 20.9+.
2. `npm ci && npm run build`.
3. Run `npm run start` under a process manager.
4. Terminate TLS (Caddy, nginx, or a load balancer) and forward `X-Forwarded-For` so rate limiting sees client IPs.
5. Use Turso or another reachable libSQL URL. A local `file:` SQLite URL can work on a **single** persistent disk, but it is not supported on Vercel and is a poor fit for ephemeral filesystems.

Persist nothing from `.next` except as a build artifact. Persist Turso remotely and B2 independently.

## Backblaze B2 setup

1. Create a private bucket.
2. Create an application key restricted to that bucket.
3. Capabilities: list files, read files, write files. Large uploads need write.
4. Optional: lifecycle rules for unfinished large files (B2 can hide unfinished large files; the app cancels on client failure, but abandoned tabs can leave unfinished uploads).
5. Do not enable a public bucket URL. Previews go through `/api/files/preview`.

If the key is not restricted to one bucket, set `BLACKBLAZE_BUCKET_ID` (and name) because authorize may not return them.

## First-run checklist

1. Confirm `GET /api/auth/status` returns `configured: false`.
2. Complete passkey setup and store recovery codes offline.
3. Upload a small JPEG and confirm it appears under Files.
4. Confirm a signed-out request to `/` redirects to `/login`.
5. Confirm `POST /api/upload` returns 410.
6. Confirm security headers on a production response (`Content-Security-Policy`, `Strict-Transport-Security`).

## CI/CD (recommended; not implemented in-repo)

Until a workflow exists, run the same commands locally before deploy. A minimal GitHub Actions pipeline for `main`:

```yaml
name: ci
on:
  push:
    branches: [main]
  pull_request:
jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: 24
          cache: npm
      - run: npm ci
      - run: npm run lint
      - run: npm run test:run
      - run: npm run build
      - run: npx playwright install --with-deps
      - run: npm run test:e2e
```

Suggested release flow:

1. PR: lint, unit tests, build, e2e.
2. Merge to `main`.
3. Platform builds and deploys (Vercel Git integration or self-hosted pull).
4. Smoke-test `/login`, `/api/auth/status`, and one authenticated preview.

Do not run production deploys from a dirty tree. Keep Turso and B2 credentials in the host secret store.

## Rollback

- **App:** redeploy the previous platform build or git SHA.
- **Auth DB:** schema is additive `IF NOT EXISTS` only; rolling back the app does not require a down migration today.
- **B2 objects:** deploys do not mutate historical objects. A bad upload client could write objects; delete those in the B2 console if needed.
- **Secrets:** rotating B2 keys or session secrets is independent of app rollback. See [Runbook](./RUNBOOK.md).

## Configuration drift to watch

| Symptom | Likely mismatch |
| --- | --- |
| Passkey ceremony fails | RP ID / origin / HTTPS |
| `TURSO_DATABASE_URL is required in production` | Missing Turso URL |
| Vercel file DB error | Local SQLite URL on Vercel |
| Uploads blocked in browser | CSP or B2 CORS / network |
| Session cookie missing | Not on HTTPS while using `__Host-` cookies |
