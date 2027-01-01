# Architecture Decision Records

Decisions that shaped Gallery backup. Individual records live in [`docs/adr/`](./adr/). Status is **Accepted** unless noted.

| ID | Title | Status |
| --- | --- | --- |
| [0001](./adr/0001-nextjs-app-router.md) | Next.js App Router as the application runtime | Accepted |
| [0002](./adr/0002-direct-to-b2-uploads.md) | Browser uploads directly to Backblaze B2 | Accepted |
| [0003](./adr/0003-passkey-owner-auth.md) | Single-owner passkey authentication | Accepted |
| [0004](./adr/0004-libsql-auth-store.md) | libSQL / Turso for auth state only | Accepted (amended by 0012 and 0013) |
| [0005](./adr/0005-b2-file-catalog.md) | B2 as the file catalog; no media SQL table | Accepted (amended by 0012, 0013, and gallery delete) |
| [0006](./adr/0006-taken-at-file-info.md) | Store capture time in B2 file info | Accepted |
| [0007](./adr/0007-authenticated-preview-proxy.md) | Authenticated preview proxy | Accepted (amended by 0013 and range-aware preview) |
| [0008](./adr/0008-feature-modules.md) | Feature-oriented source layout | Accepted |
| [0009](./adr/0009-e2e-auth-bypass.md) | Local-only e2e auth bypass | Accepted (amended by 0015) |
| [0010](./adr/0010-ci-gated-vercel-deploys.md) | CI-gated Vercel deployments | Accepted |
| [0011](./adr/0011-nonce-csp.md) | Nonce-based script policy | Accepted |
| [0012](./adr/0012-collection-overlay.md) | Collection overlay metadata in Turso | Accepted (amended by 0019) |
| [0013](./adr/0013-share-links.md) | Capability share links | Accepted (amended by 0016 and 0020) |
| [0014](./adr/0014-bucket-storage-interface.md) | Bucket storage behind a shared provider interface | Accepted |
| [0015](./adr/0015-development-auth-bypass.md) | Skip auth during local development | Accepted |
| [0016](./adr/0016-share-pin-and-access-log.md) | Optional share PIN and access log | Accepted (amended by 0017) |
| [0017](./adr/0017-share-pin-anti-bot.md) | Share PIN anti-bot and hourly IP retry limit | Accepted |
| [0018](./adr/0018-gallery-thumbnails.md) | Authenticated gallery thumbnails | Accepted |
| [0019](./adr/0019-collection-cover.md) | Collection cover picker | Accepted |
| [0020](./adr/0020-collection-share-links.md) | Collection capability share links | Accepted |

New ADRs should use the next number, keep this index in sync, and record context, decision, and consequences.

- [0021: Recoverable deletion, durable uploads, and explicit migrations](./adr/0021-reliability-and-recovery.md)
