# ADR 0014: Bucket storage behind a shared provider interface

- **Status:** Accepted
- **Date:** 2026-12-26

## Context

Gallery backup talks to Backblaze B2 through B2-named helpers (`lib/b2.ts`, `b2-direct.ts`). Listing, download, and upload authorization are the right operations for this app, but those names and modules would leak into every future object store. The product still uses one private bucket as the file catalog (ADR 0005) and still uploads from the browser (ADR 0002).

## Decision

Object-store access goes through `BucketStorage` in `lib/storage/types.ts`. `BackblazeB2Storage` is the only implementation today. Application code imports the singleton from `lib/storage/index.ts`:

```ts
export const storage: BucketStorage = new BackblazeB2Storage()
```

To switch providers, implement the same interface in a new class and change that one construction. Method names stay `listFiles`, `downloadFile`, `deleteFile`, `createSimpleUploadTarget`, and the rest of the contract.

Object-key rules (`buildObjectKey`, `isSafeObjectKey`) stay provider-agnostic.

## Consequences

- Listing, preview, share media, and upload handlers no longer import B2 helpers by name.
- B2 credentials, authorize URL rules, and `b2api/v3` stay inside `BackblazeB2Storage`.
- The browser upload client still speaks the current B2 transfer protocol (`X-Bz-*` headers, SHA-1 parts). A later provider needs a class for this interface **and** a matching browser upload path if its direct-upload protocol differs.
- CSP `connect-src` still allows Backblaze upload hosts. A new provider must update `lib/csp.ts` as well.
- Hetzner Storage Box is SFTP/WebDAV, not an object store with browser upload URLs. Hetzner Object Storage is the closer S3-style fit for this interface.
