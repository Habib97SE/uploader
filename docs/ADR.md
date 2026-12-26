# Architecture Decision Records

Decisions that shaped Gallery backup. Individual records live in [`docs/adr/`](./adr/). Status is **Accepted** unless noted.

| ID | Title | Status |
| --- | --- | --- |
| [0001](./adr/0001-nextjs-app-router.md) | Next.js App Router as the application runtime | Accepted |
| [0002](./adr/0002-direct-to-b2-uploads.md) | Browser uploads directly to Backblaze B2 | Accepted |
| [0003](./adr/0003-passkey-owner-auth.md) | Single-owner passkey authentication | Accepted |
| [0004](./adr/0004-libsql-auth-store.md) | libSQL / Turso for auth state only | Accepted (amended by 0012 and 0013) |
| [0005](./adr/0005-b2-file-catalog.md) | B2 as the file catalog; no media SQL table | Accepted (amended by 0012 and 0013) |
| [0006](./adr/0006-taken-at-file-info.md) | Store capture time in B2 file info | Accepted |
| [0007](./adr/0007-authenticated-preview-proxy.md) | Authenticated preview proxy | Accepted (amended by 0013) |
| [0008](./adr/0008-feature-modules.md) | Feature-oriented source layout | Accepted |
| [0009](./adr/0009-e2e-auth-bypass.md) | Local-only e2e auth bypass | Accepted |
| [0010](./adr/0010-ci-gated-vercel-deploys.md) | CI-gated Vercel deployments | Accepted |
| [0011](./adr/0011-nonce-csp.md) | Nonce-based script policy | Accepted |
| [0012](./adr/0012-collection-overlay.md) | Collection overlay metadata in Turso | Accepted |
| [0013](./adr/0013-share-links.md) | Capability share links | Accepted |

New ADRs should use the next number, keep this index in sync, and record context, decision, and consequences.
