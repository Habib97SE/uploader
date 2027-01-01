# Deployment guide

Production runs on **Vercel**. GitHub Actions is the CI/CD gate: a push or pull request must pass audit, lint, typecheck, unit tests, the production build, and Playwright before anything is uploaded to Vercel.

`vercel.json` sets `git.deploymentEnabled` to `false`, so Vercel’s Git integration no longer deploys on push. GitHub Actions builds with the Vercel CLI and uploads the prebuilt output. If any required check fails, the deploy jobs do not run and production stays on the last successful deployment.

Quality checks still work on the developer machine. CI is the release gate.

## Infrastructure

| Component | Role |
| --- | --- |
| GitHub Actions | Lint, typecheck, Vitest, Playwright, `npm audit`, gated Vercel deploys |
| Vercel | HTTPS hosting, production and preview deployments |
| GitHub `Habib97SE/uploader` | Source of truth |
| Turso (libSQL) | Auth database (required; Vercel cannot use a local SQLite file) |
| Backblaze B2 | Private media bucket |
| Custom domain | Must match WebAuthn RP ID and origin |

This is a single-owner personal deployment. Treat the hostname, B2 key, Turso token, auth secrets, and `VERCEL_TOKEN` as production credentials.

## What “CI/CD” means here

| Step | Where it happens |
| --- | --- |
| Dependency audit (`npm audit --audit-level=high`) | GitHub Actions on every PR and `main` push |
| Lint, typecheck, unit tests, `next build` | GitHub Actions |
| Playwright | GitHub Actions |
| Preview deploy | GitHub Actions, after checks pass, for same-repo pull requests |
| Production deploy | GitHub Actions, after checks pass, on `main` |
| Rollback | Vercel dashboard: promote a previous successful deployment |

A high or critical npm advisory fails the audit job. Failed audit, tests, lint, typecheck, build, or e2e skip both preview and production deploys.

Moderate and low advisories do not fail CI. Dependabot opens weekly PRs for npm and GitHub Actions updates.

## Release procedure

1. On the local branch, run:

```bash
npm run lint
npm run typecheck
npm run test:run
npm run build
```

Run Playwright when the change touches the browser, cookies, uploads, or the gallery:

```bash
npx playwright install   # once
npm run test:e2e
```

2. Open a pull request, or push to `main`.
3. Wait for the **CI** workflow. Production deploys only if every required job is green.
4. Smoke-test production (or the preview, if that is the target):
   - signed-out `/` redirects to `/login`
   - `GET /api/auth/status` returns JSON
   - after sign-in, `/files` loads and one file opens in the lightbox

Do not deploy from a dirty working tree. Keep Turso and B2 credentials in Vercel environment variables, not in git. Keep the Vercel CLI token in GitHub Actions secrets.

If CI is red, production is unchanged. Fix the failure and push again. A newly published high advisory can fail audit with no app change; bump or replace the affected package, then rerun.

## First-time Vercel and GitHub setup

1. Import `Habib97SE/uploader` into Vercel if it is not already linked.
2. Framework preset: Next.js. Install: `npm install`. Build: `npm run build`. Output: default.
3. Set the production branch to `main`.
4. Confirm `vercel.json` disables Git deployments (`git.deploymentEnabled: false`).
5. Create a Turso database. Add the production environment variables below for **Production**. Add Preview values only if preview URLs should use real B2/Turso.
6. Attach the production domain.
7. Set `WEBAUTHN_RP_ID` to that hostname and `WEBAUTHN_ORIGIN` to `https://<that-hostname>`.
8. Create a Vercel access token scoped to this project if possible.
9. In GitHub, add Actions secrets:
   - `VERCEL_TOKEN`
   - `VERCEL_ORG_ID` (`team_HB0WJsUUlvAaE9FRXavmOnRd` for the linked team)
   - `VERCEL_PROJECT_ID` (`prj_5XWf1Funmshn61iQ0nk1jW2HpRze`)
10. Create GitHub environments named `preview` and `production`, and restrict `production` to `main`. In **each** environment, add `TURSO_DATABASE_URL` and `TURSO_AUTH_TOKEN` as environment secrets for that environment's database. The token must allow schema changes; do not use the read-only backup token. These values should match the database configured in Vercel for that deployment.
11. Push this CI configuration. The first green `main` run deploys production through Actions.
12. Open `/login` and complete setup with `AUTH_SETUP_SECRET`. Save the recovery codes offline.

Add the GitHub secrets **before** the commit that disables Git deployments lands on `main`. Otherwise Vercel will stop auto-deploying and Actions will be unable to deploy until the secrets exist.

Vercel sets `VERCEL=1`. That disables the e2e auth bypass. A `file:` Turso URL fails with `Vercel auth storage must use a hosted Turso database`.

`next build` in the quality job does not need production secrets. The deploy jobs pull Production or Preview env from Vercel before `vercel build`. The migration step runs separately with the database credentials injected from GitHub environment secrets. It does not read the pulled Vercel environment file: secret values in that file can be replaced with `[SENSITIVE]` placeholders.

### Migration fails with `URL_INVALID` and `[SENSITIVE]`

`[SENSITIVE]` is a literal redaction placeholder, not a database URL. Downloading Vercel's environment file does not make an unreadable secret available to a standalone Node.js script. Keep the variables protected in Vercel and supply their real values through GitHub environment secrets for the migration job.

In GitHub, open **Settings → Environments → production → Environment secrets** and add:

- `TURSO_DATABASE_URL`: the actual Turso connection URL, such as `libsql://your-database.turso.io`.
- `TURSO_AUTH_TOKEN`: a token for the same database with permission to apply migrations.

Repeat for `preview` using its separate database, then rerun the workflow after pushing the updated CI configuration. If a secret's original value is unavailable, obtain a replacement through the database provider and update the corresponding Vercel and GitHub environments. Do not copy `[SENSITIVE]` into GitHub secrets or print environment-file contents to debug this.

The migration CLI now checks missing and masked credentials before connecting and reports malformed URLs without logging their values. See [Vercel's secret variable documentation](https://vercel.com/docs/environment-variables/sensitive-environment-variables) and the [CLI placeholder issue](https://github.com/vercel/vercel/issues/17514).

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

`vercel build` on the GitHub runner needs the same auth and B2 variables the runtime needs if a route is evaluated during build. Those values come from `vercel pull`, so they must already be set on the Vercel project.

## GitHub Actions secrets

| Secret | Purpose |
| --- | --- |
| `VERCEL_TOKEN` | Authenticates the Vercel CLI on the runner |
| `VERCEL_ORG_ID` | Team or account that owns the Vercel project |
| `VERCEL_PROJECT_ID` | Project to deploy |

The workflow reads `VERCEL_TOKEN` from the environment, not from a `--token` flag.

## Backblaze B2 setup

1. Create a private bucket.
2. Create an application key restricted to that bucket.
3. Capabilities: list files, read files, write files, and delete files. Large uploads need write.
4. Optional: lifecycle rules for unfinished large files.
5. Do not enable a public bucket URL. Owner previews go through `/api/files/preview`. Gallery tiles use `/api/files/thumb`. Owner downloads go through `/api/files/download`. Share links go through `/s/<token>` and `/api/shares/<token>/media`.

If the key is not restricted to one bucket, set `BLACKBLAZE_BUCKET_ID` (and name) because authorize may not return them.

## First-run checklist

1. Confirm `GET /api/auth/status` returns `configured: false` on a new auth database.
2. Complete passkey setup and store recovery codes offline.
3. Upload a small JPEG and confirm it appears under Files.
4. Confirm a signed-out request to `/` redirects to `/login`.
5. Create a share link and confirm a signed-out browser can open `/s/<token>`.
6. Confirm `POST /api/upload` returns 410.
7. Confirm security headers on the production response (`Content-Security-Policy`, `Strict-Transport-Security`).
8. Confirm a failing CI run does not create a new production deployment.

## Rollback

- **App:** in Vercel, open Deployments, select the last good production deployment, and promote it. Git can stay on the bad commit until a fix is pushed. The next green `main` run deploys again.
- **Auth DB:** migrations run before deploy; production requests check the exact schema version. Roll back only to a compatible application or use a separately restored database. Back up before migrating.
- **B2 objects:** gallery deletion enters a 30-day trash; the daily maintenance cron permanently purges expired versions. Disable maintenance on restored/staging databases sharing a live bucket.
- **Secrets:** rotating B2 keys or session secrets is independent of app rollback. See [Runbook](./RUNBOOK.md).
- **Vercel token:** revoke and replace `VERCEL_TOKEN` in GitHub if it leaks. Existing deployments stay up.

Redeploying after an env-var change is required. Use **workflow_dispatch** on `main`, or push a commit, so Actions rebuilds with the new Vercel env. Promoting an old deployment does not pick up new secrets.

## Configuration drift to watch

| Symptom | Likely mismatch |
| --- | --- |
| Passkey ceremony fails | RP ID / origin does not match the Vercel domain |
| `TURSO_DATABASE_URL is required in production` | Missing Turso URL on Vercel |
| Vercel file DB error | Local SQLite URL on Vercel |
| Uploads blocked in browser | CSP or B2 network path |
| Session cookie missing | Site not on HTTPS (`__Host-` cookies) |
| Preview login fails | Preview host not listed in `WEBAUTHN_ORIGIN` |
| Push to `main` does not deploy | CI failed, or `VERCEL_*` secrets missing |
| Vercel still deploys on every push | `vercel.json` not on the default branch, or Git deployments re-enabled |

## Reliability rollout

Configure `CRON_SECRET` in Vercel and the database-backup workflow secrets in GitHub. Run `npm run db:migrate` before serving production traffic. CI runs the migration with database credentials supplied by GitHub environment secrets before deploy. Follow [Reliability](./RELIABILITY.md) for encrypted backups, restore drills, cron limits, and media protection.
