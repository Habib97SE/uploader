# ADR 0002: Browser uploads directly to Backblaze B2

- **Status:** Accepted
- **Date:** 2026-12-24

## Context

iPhone videos can be large. Proxying file bodies through Next.js (or Vercel) hits request size limits, memory, and duration caps. An earlier path used `POST /api/upload` for the file body; that route now returns 410.

## Decision

The server only **authorizes** uploads:

- files &lt; 100 MiB: return a B2 upload URL and short-lived upload token; the browser POSTs bytes to B2
- larger files: `b2_start_large_file`, then 10 MiB parts, then `b2_finish_large_file`

The server verifies the result with `b2_get_file_info` or finish metadata. Max object size is 10 GiB.

## Consequences

- App servers stay small; B2 receives the bandwidth.
- CSP must allow browser `connect-src` to Backblaze hosts.
- Upload tokens are exposed to the authenticated browser for the duration of the upload.
- The client must compute SHA-1 and drive multipart state.
- Abandoned large uploads need cancel / B2 cleanup.
