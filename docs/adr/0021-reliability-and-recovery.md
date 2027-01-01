# ADR 0021: Recoverable deletion, durable uploads, and explicit database migrations

Status: Accepted

## Context

A personal media archive needs protection against accidental deletion and unreliable mobile connections. Immediate B2 version deletion and in-memory upload progress leave little room for recovery. Schema changes during production requests also make deployment and cold starts unpredictable.

## Decision

- Keep B2 as the archive catalog; add SQL lifecycle metadata rather than a second full file index.
- Move deleted originals to a 30-day logical trash. Retain membership and covers until purge; revoke individual links atomically. Restore returns membership, including shared collections, while individual file links remain revoked.
- Persist purge state before storage deletion. Retry storage and transactional metadata cleanup; never restore a file after purge has started.
- Use seven-day server upload sessions and browser IndexedDB checkpoints for files of at least 100 MiB. Resume consults B2 and verifies local existing-part hashes. Retain sessions on transfer errors; cancel explicitly or on expiry.
- Use numbered migrations in a write transaction. Adopt the legacy schema without resetting owner identity. Run migrations during deployment; production requests check the version. Development and tests migrate automatically.
- Export consistent encrypted database snapshots separately from request handling. Provide empty-target restoration and an isolated restore drill. Keep encryption keys separately from retained backup artifacts.
- Run a bearer-secret protected maintenance endpoint daily, with bounded batches and retryable failures. Media replication and retention remain storage-account operations using credentials separate from the application.

## Consequences

SQL is now required when filtering media and serving thumbnails. Losing the database loses trash visibility as well as collections and auth, so protected media copies remain essential. Restored older databases can contain stale upload state and previously revoked links; recovery must isolate staging and review shares before reopening access.

This supersedes the request-time schema setup in ADR 0004 and failure-cancellation behavior for new large uploads in ADR 0002. Legacy upload endpoints remain compatible. Pagination, full archive deduplication, and native iOS background execution are not added by this decision.
