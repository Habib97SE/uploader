# ADR 0016: Optional share PIN and access log

- **Status:** Accepted (amended by [ADR 0017](./0017-share-pin-anti-bot.md))
- **Date:** 2026-12-26
- **Amends:** [ADR 0013](./0013-share-links.md)

## Context

A capability URL was enough to view a shared file. The owner also could not see whether that URL had been opened. A forwarded link should be able to require a short PIN, and the owner should see when a link was used.

## Decision

Keep share links as hashed capability tokens. Add two owner controls on the same create flow:

- A PIN is optional. When set, it is 4 to 8 digits. Turso stores a scrypt hash, never the PIN. The visitor enters the PIN on `/s/<token>`. A successful unlock sets an HTTP-only cookie bound to that share and PIN hash. `/api/shares/<token>/media` requires that cookie when a PIN is set.
- PIN attempts are rate-limited per share and IP. The PIN is shown to the owner once, after the link is created.
- Opening `/s/<token>` after access is granted writes an access row (time, IP, user agent) and updates the share’s last-opened time and open count. The owner sees that log in the share dialog. Media byte-range requests are not logged.

Links without a PIN keep the previous “URL is enough” behavior.

## Consequences

- A leaked URL for a PIN-protected share is not enough to view the file.
- A 4-digit PIN is weak without rate limiting; unlock stays limited even though the URL is unguessable.
- Turso now stores PIN hashes, unlock attempt rows, and access logs, including visitor IPs.
- The request proxy must treat `/api/shares/<token>/unlock` as public, like share media.
