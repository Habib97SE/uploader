# ADR 0017: Share PIN anti-bot and hourly IP retry limit

- **Status:** Accepted
- **Date:** 2026-12-27
- **Amends:** [ADR 0016](./0016-share-pin-and-access-log.md)

## Context

A 4-digit PIN is easy to guess if a script can post unlocks without limit. The earlier limit allowed 5 failed PINs per IP per share, or 12 per share, in 15 minutes, and did not check whether the unlock came from the PIN form.

## Decision

Keep the public same-origin unlock route. Add a first-party check that does not load a third-party CAPTCHA, because the page CSP allows only nonce scripts.

- When `/s/<token>` is locked, the page issues an HMAC challenge bound to the share id and the session secret.
- Unlock requires that challenge, an empty honeypot field, and a challenge age of at least 400 ms and at most 30 minutes.
- A failed check uses a generic error. Failed PIN tests and failed anti-bot checks count toward 5 attempts per IP per share per hour. A lock on one share does not block a correct PIN on a different share.
- A successful unlock is recorded and does not consume that budget.

## Consequences

- Automated PIN guessing is slower: each attempt needs a fresh form challenge and the hourly IP cap.
- Visitors still unlock without a third-party widget.
- Turso keeps `share_pin_attempts` and indexes `(ip, created_at)`.
- Unlock clients must send `pin`, `challenge`, and `website`.
