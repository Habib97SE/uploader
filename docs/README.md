# Gallery Backup (Uploader)

Private web app for backing up iPhone photos and videos to a Backblaze B2 bucket, then browsing them by capture date.

The product name in the UI is **Gallery backup**. The repository name is `uploader`. The current package version is `0.1.0`.

## What it does

- Requires a single owner to unlock the gallery with a passkey (Face ID, Touch ID, or another authenticator).
- Accepts photos and videos only, including multiple files, drag and drop, and paste.
- Uploads files **directly from the browser to Backblaze B2**. The Next.js server authorizes each upload; it does not proxy file bytes.
- Stores a capture timestamp (`taken-at`) on each object so the gallery can group files by the day they were taken.
- Lists backed-up files, shows storage stats, and surfaces “On this day” memories across years. The owner can search by name, filter by type and year, switch between list and grid views, open a file in a lightbox with previous, next, and swipe, add selected files to a collection, download selected originals, and delete selected originals. Gallery tiles use small thumbnails that load as they near the viewport.
- Lets the owner group photos and videos into virtual collections that appear as folders without creating B2 prefixes. The owner can choose the folder cover.
- Lets the owner create a share link so someone else can view one file or one collection without signing in. Expiry can be 1 day, 7 days, 30 days, 1 year, never, or a custom date and time. A PIN is optional. The share dialog shows whether each active link was opened.
- Proxies file previews, thumbnails, and original downloads through authenticated APIs, and shared files through a token-gated API, so the bucket stays private. Video previews honor byte-range requests so playback can start, seek, and read duration without fetching the whole object.

This is a **single-owner** application. There is no multi-user account model. A share link reveals one file or one collection, not the gallery.

## Stack

| Layer | Choice |
| --- | --- |
| App | Next.js 16.5.3 (App Router), React 19.3.1, TypeScript |
| UI | Tailwind CSS 4, shadcn / Base UI |
| Auth | WebAuthn passkeys via `@simplewebauthn/*`, HTTP-only session cookies |
| Auth database | libSQL / Turso (`@libsql/client`); local SQLite file in development |
| Object storage | Backblaze B2 native API (`b2api/v3`) |
| Tests | Vitest + Testing Library; Playwright |

## Prerequisites

- Node.js 20.9 or later (Next.js 16 requirement; the repo is developed on Node 24)
- npm
- A Backblaze B2 bucket and an application key that can list, upload, download, and delete files in that bucket
- A WebAuthn-capable browser for first-time setup
- For production: a hosted Turso database (local SQLite files are not used on Vercel)

## Installation

```bash
git clone https://github.com/Habib97SE/uploader.git
cd uploader
npm install
cp .env.example .env
```

Fill in `.env`. Do not commit `.env` or `.env.production`.

### Environment variables

| Variable | Required | Purpose |
| --- | --- | --- |
| `BLACKBLAZE_BUCKET_KEY_ID` | Yes | B2 application key ID |
| `BLACKBLAZE_BUCKET_APPLICATION_KEY` | Yes | B2 application key secret |
| `BLACKBLAZE_BUCKET_ID` | If the key is not bucket-restricted | Bucket ID fallback when authorize does not return one |
| `BLACKBLAZE_BUCKET_NAME` | Recommended | Display name and download URL bucket name |
| `BLACKBLAZE_BUCKET_KEY_NAME` | No | Present in `.env.example`; unused by the app |
| `BLACKBLAZE_AUTHORIZE_URL` | No | Override for `b2_authorize_account`. Production accepts only the Backblaze authorize URL; local development and e2e may use a loopback mock |
| `AUTH_SETUP_SECRET` | Yes | One-time secret that unlocks first passkey registration; at least 16 characters |
| `AUTH_SESSION_SECRET` | Yes | HMAC-style secret used when hashing session IDs |
| `WEBAUTHN_RP_ID` | Production yes | Relying party ID, usually the site hostname (`localhost` in development) |
| `WEBAUTHN_RP_NAME` | No | Display name; defaults to `Gallery backup` |
| `WEBAUTHN_ORIGIN` | Production yes | Allowed origin(s), comma-separated. Development default: `http://localhost:3000` |
| `TURSO_DATABASE_URL` | Production yes | `file:.data/auth.sqlite` locally, or `libsql://…` hosted URL |
| `TURSO_AUTH_TOKEN` | Hosted Turso | Database auth token |

Generate secrets with a CSPRNG, for example:

```bash
openssl rand -base64 32
```

Use a different value for `AUTH_SETUP_SECRET` and `AUTH_SESSION_SECRET`.

### Backblaze B2

1. Create a **private** bucket.
2. Create an application key restricted to that bucket, with at least list, read, write, and delete capabilities.
3. Put the key ID, secret, bucket ID, and bucket name in `.env`.

The browser Content-Security-Policy allows `connect-src` to `https://*.backblaze.com` and `https://*.backblazeb2.com` so direct uploads can reach B2.

### Local database

In development, if `TURSO_DATABASE_URL` is unset, the app uses `file:.data/auth.sqlite`. That SQLite file stores auth state, collection membership, share-link hashes, optional PIN hashes, and share access logs. The `.data/` directory is created automatically and is gitignored. Schema is applied on first connection (`CREATE TABLE IF NOT EXISTS`).

## Run locally

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

First visit:

1. Go to `/login`.
2. Enter `AUTH_SETUP_SECRET`.
3. Create a passkey.
4. Save the eight recovery codes offline.
5. Upload from `/`, browse `/files`, create a share link from a file menu, and manage devices on `/security`.

## Scripts

| Command | Purpose |
| --- | --- |
| `npm run dev` | Start the Next.js development server |
| `npm run build` | Production build |
| `npm run start` | Serve the production build |
| `npm run lint` | ESLint |
| `npm run typecheck` | Generate Next.js route types, then `tsc --noEmit` |
| `npm test` | Vitest watch mode |
| `npm run test:run` | Vitest once |
| `npm run test:e2e` | Playwright: main suite, auth suite, files-error suite |
| `npm run test:e2e:ui` | Playwright UI for the main suite |

Install Playwright browsers once before the first e2e run:

```bash
npx playwright install
```

## Production notes

- Deploy through GitHub Actions after audit, lint, typecheck, unit tests, build, and Playwright pass. Vercel Git auto-deploy is off.
- Use a hosted Turso URL. The app refuses a `file:` database when `VERCEL` is set, and requires `TURSO_DATABASE_URL` in production.
- Set `WEBAUTHN_RP_ID` to the production hostname and `WEBAUTHN_ORIGIN` to the exact HTTPS origin.
- Production cookies use the `__Host-` prefix and `Secure`.
- See [Deployment](./DEPLOYMENT.md) and [Security](./SECURITY.md).

## Documentation map

| Document | Description |
| --- | --- |
| [README](./README.md) | Overview, installation, setup |
| [PRD](./PRD.md) | Business objectives, features, requirements |
| [Architecture](./ARCHITECTURE.md) | Components and relationships |
| [API](./API.md) | Endpoints, auth, request and response shapes |
| [Database](./DATABASE.md) | Auth schema, B2 object layout, constraints |
| [Deployment](./DEPLOYMENT.md) | Build, infrastructure, release procedure |
| [Runbook](./RUNBOOK.md) | Troubleshooting and incident handling |
| [Security](./SECURITY.md) | Authentication, authorization, data protection |
| [ADRs](./ADR.md) | Technical decisions and reasoning |
| [Developer guide](./DEVELOPER_GUIDE.md) | Conventions and workflows |
| [Testing](./TESTING.md) | Strategy and how to run tests |
| [Disaster recovery](./DISASTER_RECOVERY.md) | Backup and restore |
| [Changelog](./CHANGELOG.md) | Product and technical changes |
| [Roadmap](./ROADMAP.md) | Planned work |

## Repository layout

```text
app/                 App Router pages and HTTP route handlers
components/          Shared UI (header, mobile bar, shadcn primitives)
features/auth/       Passkeys, sessions, recovery, login UI
features/upload/     Direct-to-B2 upload queue and server handlers
features/files/      Gallery listing, grouping, search and filters, previews, thumbnails
features/collections/ Virtual collections and membership APIs
features/shares/      Share-link create, revoke, and public viewing
lib/                 Storage provider, media helpers, timestamps, shared DB
e2e/                 Playwright specs and mock B2
test/                Vitest harnesses
docs/                Project documentation
proxy.ts             Edge request gate (session cookie / login redirect)
```

## Reliability operations

See [backup, trash, and interrupted uploads](./RELIABILITY.md) for rollout, encrypted backups, restore drills, cron setup, and upload recovery.
