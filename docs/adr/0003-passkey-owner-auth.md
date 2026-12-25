# ADR 0003: Single-owner passkey authentication

- **Status:** Accepted
- **Date:** 2026-12-24

## Context

The gallery is personal. Password databases add reset flows and phishing risk. The primary device is an iPhone with Face ID.

## Decision

- One owner, identified by `meta.owner_user_id`.
- First claim requires `AUTH_SETUP_SECRET`, then a WebAuthn passkey.
- Sign-in is passkey with user verification.
- Eight scrypt-hashed recovery codes cover total passkey loss.
- Sessions are random IDs in HTTP-only cookies; the DB stores a secret-keyed hash.

## Consequences

- No email, OAuth, or password reset.
- WebAuthn RP ID and origin must match production DNS.
- Lost passkeys **and** recovery codes require an operational auth reset; media in B2 is unaffected.
- The UI can add and remove passkeys. The last one cannot be removed.
