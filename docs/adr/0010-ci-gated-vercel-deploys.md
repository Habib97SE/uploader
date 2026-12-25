# ADR 0010: CI-gated Vercel deployments

- **Status:** Accepted
- **Date:** 2026-12-25

## Context

Vercel Git integration deployed every push to `main` as soon as `next build` succeeded. That path never ran Vitest, Playwright, ESLint, or a dependency audit. A high-severity advisory or a failing test could still reach production.

## Decision

Disable Vercel Git deployments with `git.deploymentEnabled: false`. GitHub Actions runs the audit and test jobs, then deploys with `vercel pull`, `vercel build`, and `vercel deploy --prebuilt`. Production deploy requires a green pipeline on `main`. High or critical npm advisories fail CI.

## Consequences

- A red CI run leaves production on the last good deployment.
- Preview URLs come from same-repo pull requests after the same checks, not from every branch push.
- GitHub must hold `VERCEL_TOKEN`, `VERCEL_ORG_ID`, and `VERCEL_PROJECT_ID`.
- A newly published high advisory can block deploys until the dependency is updated.
