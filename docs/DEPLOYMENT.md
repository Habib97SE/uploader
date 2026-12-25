# Deployment guide

Production runs on **Vercel**. There is no separate CI server and no GitHub Actions workflow. Delivery is Vercel’s Git integration: a push to the connected repository builds the Next.js app and publishes it.

Quality checks (`lint`, Vitest, Playwright) run on the developer machine before push. Vercel’s build is the deploy gate: if `next build` fails, the deployment does not go live.

The app does not need a Dockerfile or `vercel.json`. Production configuration in code assumes HTTPS and a hosted Turso database.

## Infrastructure

| Component | Role |
| --- | --- |
| Vercel | Build, HTTPS, production and preview deployments |
| GitHub `Habib97SE/uploader` | Source of truth; Vercel deploys from this repo |
| Turso (libSQL) | Auth database (required; Vercel cannot use a local SQLite file) |
| Backblaze B2 | Private media bucket |
| Custom domain | Must match WebAuthn RP ID and origin |

This is a single-owner personal deployment. Treat the hostname, B2 key, Turso token, and auth secrets as production credentials.

## What “CI/CD” means here

| Step | Where it happens |
| --- | --- |
| Lint, unit tests, e2e | Local machine (`npm run lint`, `npm run test:run`, `npm run test:e2e`) |
| Production build | Vercel, on each Git push |
| Preview deploy | Vercel, for non-production branches and pull requests |
| Production deploy | Vercel, when the production branch updates (usually `main`) |
| Rollback | Vercel dashboard: promote a previous successful deployment |

Vercel does **not** run Vitest or Playwright unless a separate check is added later. A green Vercel deploy only means the Next.js build succeeded.

## Release procedure

1. On the local branch, run:

```bash
npm run lint
npm run test:run
npm run build
```

Run Playwright when the change touches the browser, cookies, uploads, or the gallery:

```bash
npx playwright install   # once
npm run test:e2e
```

2. Push to GitHub.
3. Wait for the Vercel deployment to finish. Open the deployment URL.
4. Smoke-test production (or the preview, if that is the target):
   - signed-out `/` redirects to `/login`
   - `GET /api/auth/status` returns JSON
   - after sign-in, `/files` loads and one preview opens

Do not deploy from a dirty working tree. Keep Turso and B2 credentials in Vercel environment variables, not in git.

## First-time Vercel setup

1. Import `Habib97SE/uploader` into Vercel.
2. Framework preset: Next.js. Install: `npm install`. Build: `npm run build`. Output: default.
3. Set the production branch to `main`.
4. Create a Turso database. Add the production environment variables below for **Production**. Add Preview values only if preview URLs should use real B2/Turso.
5. Attach the production domain.
6. Set `WEBAUTHN_RP_ID` to that hostname and `WEBAUTHN_ORIGIN` to `https://<that-hostname>`.
7. Redeploy so the new env vars apply.
8. Open `/login` and complete setup with `AUTH_SETUP_SECRET`. Save the recovery codes offline.

Vercel sets `VERCEL=1`. That disables the e2e auth bypass. A `file:` Turso URL fails with `Vercel auth storage must use a hosted Turso database`.

## Environment (Vercel)

Set these in the Vercel project. Never commit them.

```text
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

Vercel already sets `NODE_ENV=production` on Production and Preview builds.

Notes:

- `WEBAUTHN_ORIGIN` may be a comma-separated list if more than one exact origin must work.
- `WEBAUTHN_RP_ID` is the hostname (`gallery.example.com`), not a full URL.
- Changing RP ID or origin invalidates existing passkeys for that site.
- Rotating `AUTH_SESSION_SECRET` invalidates all sessions.
- Leave `E2E_AUTH_BYPASS` unset.
- Leave `BLACKBLAZE_AUTHORIZE_URL` unset in production.
- Preview deployments use `*.vercel.app` hosts. Passkeys will not work on a preview unless that preview origin is listed in `WEBAUTHN_ORIGIN` and the RP ID matches. Prefer a separate Turso database for Preview so previews cannot share production sessions.

Generate secrets:

```bash
openssl rand -base64 32
```

`next build` on Vercel needs the same auth and B2 variables the runtime needs if a route is evaluated during build. Set them on the project before the first production deploy.

## Backblaze B2 setup

1. Create a private bucket.
2. Create an application key restricted to that bucket.
3. Capabilities: list files, read files, write files. Large uploads need write.
4. Optional: lifecycle rules for unfinished large files.
5. Do not enable a public bucket URL. Previews go through `/api/files/preview`.

If the key is not restricted to one bucket, set `BLACKBLAZE_BUCKET_ID` (and name) because authorize may not return them.

## First-run checklist

1. Confirm `GET /api/auth/status` returns `configured: false` on a new auth database.
2. Complete passkey setup and store recovery codes offline.
3. Upload a small JPEG and confirm it appears under Files.
4. Confirm a signed-out request to `/` redirects to `/login`.
5. Confirm `POST /api/upload` returns 410.
6. Confirm security headers on the production response (`Content-Security-Policy`, `Strict-Transport-Security`).

## Rollback

- **App:** in Vercel, open Deployments, select the last good production deployment, and promote it. Git can stay on the bad commit until a fix is pushed.
- **Auth DB:** schema is additive `IF NOT EXISTS` only; rolling back the app does not require a down migration today.
- **B2 objects:** deploys do not mutate historical objects. Delete bad uploads in the B2 console if needed.
- **Secrets:** rotating B2 keys or session secrets is independent of app rollback. See [Runbook](./RUNBOOK.md).

Redeploying after an env-var change is required; Vercel does not always apply new secrets to an already-built deployment.

## Configuration drift to watch

| Symptom | Likely mismatch |
| --- | --- |
| Passkey ceremony fails | RP ID / origin does not match the Vercel domain |
| `TURSO_DATABASE_URL is required in production` | Missing Turso URL on Vercel |
| Vercel file DB error | Local SQLite URL on Vercel |
| Uploads blocked in browser | CSP or B2 network path |
| Session cookie missing | Site not on HTTPS (`__Host-` cookies) |
| Preview login fails | Preview host not listed in `WEBAUTHN_ORIGIN` |
