# Gallery backup

Private web app for backing up iPhone photos and videos to Backblaze B2, browsing them by the day they were taken, searching and filtering the gallery, moving selected originals to a recoverable trash, and sharing one file through a capability URL.

**Documentation:** [docs/README.md](./docs/README.md)

## Quick start

```bash
npm install
cp .env.example .env
# fill B2, auth, and WebAuthn values
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). First visit `/login`, enter `AUTH_SETUP_SECRET`, create a passkey, and save the recovery codes.

## Scripts

| Command | Purpose |
| --- | --- |
| `npm run dev` | Development server |
| `npm run build` | Production build |
| `npm run start` | Serve the production build |
| `npm run lint` | ESLint |
| `npm run typecheck` | Generate Next.js route types, then `tsc --noEmit` |
| `npm run test:run` | Unit and component tests |
| `npm run test:e2e` | Playwright suites |

## Docs

| Document | Path |
| --- | --- |
| Overview and setup | [docs/README.md](./docs/README.md) |
| Product requirements | [docs/PRD.md](./docs/PRD.md) |
| Architecture | [docs/ARCHITECTURE.md](./docs/ARCHITECTURE.md) |
| API | [docs/API.md](./docs/API.md) |
| Database | [docs/DATABASE.md](./docs/DATABASE.md) |
| Deployment | [docs/DEPLOYMENT.md](./docs/DEPLOYMENT.md) |
| Runbook | [docs/RUNBOOK.md](./docs/RUNBOOK.md) |
| Security | [docs/SECURITY.md](./docs/SECURITY.md) |
| ADRs | [docs/ADR.md](./docs/ADR.md) |
| Developer guide | [docs/DEVELOPER_GUIDE.md](./docs/DEVELOPER_GUIDE.md) |
| Testing | [docs/TESTING.md](./docs/TESTING.md) |
| Disaster recovery | [docs/DISASTER_RECOVERY.md](./docs/DISASTER_RECOVERY.md) |
| Changelog | [docs/CHANGELOG.md](./docs/CHANGELOG.md) |
| Roadmap | [docs/ROADMAP.md](./docs/ROADMAP.md) |

## Reliability rollout

Run `npm run db:migrate` before production deployment. See [Reliability](./docs/RELIABILITY.md) for encrypted database backups, restore drills, 30-day trash, resumable large uploads, and production secrets.
