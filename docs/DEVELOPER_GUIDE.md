# Developer guide

How to work in this repository without fighting the architecture.

## Principles

- Keep route files thin; put domain logic in `features/` or `lib/`.
- Server-only code imports `server-only` and must not be imported from Client Components.
- The B2 application key stays on the server. Upload tokens may be returned only to an authenticated authorize/part response.
- Auth secrets stay in the environment.
- `next dev` skips sign-in. Production and Vercel still require a session. Use `AUTH_REQUIRED=1` only when you need to exercise login locally.
- Prefer extending tests when changing auth, upload verification, or key validation.

## Tooling

| Tool | Config |
| --- | --- |
| TypeScript | `tsconfig.json`, `strict`, `@/*` → repo root |
| ESLint | `eslint.config.mjs` (Next core-web-vitals + TS) |
| Unit tests | `vitest.config.mts`, jsdom |
| Typecheck | `npm run typecheck` |
| CI | `.github/workflows/ci.yml` |
| E2E | `playwright.config.ts`, `playwright.auth.config.ts`, `playwright.error.config.ts` |
| CSS | Tailwind 4 via `app/globals.css` |
| UI primitives | `components/ui/*` (shadcn) |

Node 20.9+ is required by Next.js 16; Node 24 matches `@types/node` in this repo.

## Local workflow

```bash
cp .env.example .env   # fill secrets
npm install
npm run dev
```

Useful checks before a change is done. GitHub Actions runs the same gate on every pull request and `main` push, then deploys only if it passes:

```bash
npm run lint
npm run typecheck
npm run test:run
npm run build
npm audit --audit-level=high
```

Run Playwright when behavior spans the browser, cookies, or B2 listing:

```bash
npx playwright install   # once
npm run test:e2e
```

## Project layout

```text
app/                     Routes only: pages and route handlers
components/              Shared chrome and shadcn primitives
features/auth/           Login, sessions, WebAuthn, security UI
features/upload/         Queue UI, client upload, B2 authorize/complete
features/files/          Listing UI, date grouping, search and filters, load helpers
features/collections/    Virtual folders, membership APIs, collection UI
features/shares/         Share links, expiry, public viewer
lib/                     Storage provider, media detection, taken-at, shared DB
proxy.ts                 Cookie gate
e2e/                     Playwright + mock B2
test/                    Auth env harness, cookie jar, EXIF fixtures
docs/                    This documentation set
```

Client Components are marked `"use client"`. Pages that need a session wrap loaders in `RequireAuth`. The public share page `/s/[token]` does not.

## Coding conventions

- TypeScript throughout; avoid `any`.
- Use `@/` imports.
- JSON APIs return `{ error: string }` on failure.
- Validate object keys with `isSafeObjectKey` before touching storage downloads, deletes, or completing uploads.
- Talk to the bucket through `storage` from `@/lib/storage`. Switch providers by constructing a different `BucketStorage` class in `lib/storage/index.ts`.
- Mutating browser APIs that change auth, start uploads, or delete gallery files should call `assertSameOrigin`.
- Do not add a SQL table for files unless ADR 0005 is revisited. Collection membership may store B2 object keys, including an optional cover key ([ADR 0012](./adr/0012-collection-overlay.md), [ADR 0019](./adr/0019-collection-cover.md)). Share links store token hashes, optional PIN hashes, and access logs, not file catalogs ([ADR 0013](./adr/0013-share-links.md), [ADR 0016](./adr/0016-share-pin-and-access-log.md), [ADR 0020](./adr/0020-collection-share-links.md)).
- Do not reintroduce uploading file bodies through `/api/upload`.
- Date display helpers belong in `features/files/lib/display.ts`. Gallery name, type, and year filters, plus the list or grid view, belong in `features/files/lib/filter.ts` and stay URL-driven.
- Timestamp plausibility belongs in `lib/taken-at.ts`.

Naming:

- Cookies: `gallery_*` in development, `__Host-gallery_*` in production.
- B2 env vars keep the existing `BLACKBLAZE_*` prefix (including the historical spelling).

## Adding an API route

1. Add `app/api/.../route.ts`.
2. Call `requireApiSession()` unless the route is part of `/api/auth` or a public share-media or share-unlock URL.
3. For POST/PUT/PATCH/DELETE from the browser, call `assertSameOrigin`.
4. Return `jsonError` / `Response.json`.
5. Add a `route.test.ts` next to the handler.
6. Update [API.md](./API.md).

## Adding UI

1. Prefer existing `components/ui` primitives.
2. Keep upload/gallery/auth UI inside the matching feature folder.
3. Mobile: touch targets, `pb-28` when `MobileActionBar` is used, safe-area on the header.
4. Add a Testing Library test for new interactive behavior.

## Environment in tests

Vitest auth tests use `test/auth-env.ts` (`applyTestAuthEnv`) and `test/auth-harness.ts`. `server-only` is aliased to `test/server-only.ts`.

Playwright injects its own env and SQLite files under `.data/`. Do not point e2e at a real B2 bucket; the main suite uses `e2e/mock-b2.mjs`.

## Git

- Do not commit `.env`, `.env.production`, `.data/`, or `.next/`.
- `AGENTS.md` is maintained by Next.js agent tooling; keep it if the CLI restores it.
- Follow existing commit style: short imperative subject (`feat:`, `test:`, `refactor:`).

## Documentation

When behavior changes, update the matching file under `docs/` in the same change:

- endpoints → `API.md`
- schema → `DATABASE.md`
- auth rules → `SECURITY.md`
- new architectural choice → new ADR + `ADR.md` index

## Next.js notes

This app is on Next.js 16. APIs differ from older Next versions. Read guides under `node_modules/next/dist/docs/` before changing caching, `proxy.ts`, or route handler behavior. Session and storage listing call `io()` because `cacheComponents` is enabled.
