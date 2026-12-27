# Product Requirements Document

**Product:** Gallery backup  
**Status:** Implemented (v0.1.0)  
**Audience:** Owner-operator of a private photo and video archive

## 1. Problem

Phone galleries fill quickly. Cloud photo products couple storage, identity, and browsing in a vendor account. This product stores originals in a private Backblaze B2 bucket the owner controls, and provides a small web UI optimized for iPhone Safari: sign in, upload, and browse by the day a photo was taken.

## 2. Objectives

| ID | Objective | Success measure |
| --- | --- | --- |
| O1 | Keep the archive private | Unauthenticated users cannot list the gallery; a file is visible only through an owner-created share link |
| O2 | Make backup from iPhone practical | Multi-file upload, progress, retry, wake lock during transfer |
| O3 | Avoid routing large media through the app server | Browser uploads directly to B2 after server authorization |
| O4 | Browse by capture date, not upload date | EXIF / media timestamps stored as `taken-at` |
| O5 | Recover access without a password database | Passkeys plus one-time recovery codes |
| O6 | Keep operations small | One owner, one bucket, libSQL for auth, collection membership, and share-link hashes |

## 3. Users

**Primary user:** the gallery owner, typically on iPhone, also on desktop.

**Out of scope users:** additional household members, administrators of a multi-tenant service. A person with a share link can view that one file or collection until the link expires or is turned off.

## 4. User journeys

### 4.1 First-time setup

1. Owner deploys the app with B2 credentials and `AUTH_SETUP_SECRET`.
2. Owner opens `/login`, enters the setup secret, creates a passkey.
3. App shows eight recovery codes. Owner stores them offline.
4. Owner is signed in and can upload.

### 4.2 Daily backup

1. Owner signs in with Face ID / Touch ID.
2. Owner selects photos and videos (picker, drop, or paste).
3. Queue uploads up to five files at a time with progress.
4. Failed items can be retried or removed.

### 4.3 Browse

1. Owner opens Files.
2. Sees counts, “On this day”, collection folders, and files grouped by capture day. Can search by name, filter by type and year, and switch between list and grid views.
3. Sees small photo thumbnails as tiles near the viewport. Opens the file in a gallery lightbox through the authenticated preview proxy, which loads the original. Moves to the previous or next file with the controls, arrow keys, or a swipe, then closes back to the same list. Downloads the original from the file menu. Selects one or more files with the checkbox on each thumbnail, sees how many are selected, can clear the selection, add the selection to a collection, download the selection, and delete the selected originals after confirmation.
4. Opens `/files/day/MM-DD` for that calendar day across years.
5. Adds a photo or video to a named collection from the file menu, or adds the current selection to a collection, then opens that collection as a folder on Files. The owner can choose which member appears as the folder cover, and can share the collection with one link.
6. Creates a share link from the file menu, chooses an expiry, optionally sets a PIN, and copies the URL. Anyone with that URL can view the file until it expires or the owner turns the link off, after entering the PIN when one is set. The owner can see whether the link was opened. A collection share works the same way and shows the collection’s current members.

### 4.4 Device and recovery management

1. Owner adds another passkey on a second device.
2. Owner rotates recovery codes if the old set is lost or exposed.
3. Owner signs out this device or all devices.

## 5. Functional requirements

### 5.1 Access control

| ID | Requirement | Priority |
| --- | --- | --- |
| F-AUTH-1 | First setup requires `AUTH_SETUP_SECRET` while no passkeys exist | Must |
| F-AUTH-2 | After setup, sign-in uses WebAuthn with user verification required | Must |
| F-AUTH-3 | Passkeys are discoverable (resident keys) | Must |
| F-AUTH-4 | Sessions use HTTP-only cookies; idle timeout 2 days; absolute timeout 7 days | Must |
| F-AUTH-5 | Eight one-time recovery codes are issued at first registration and can be rotated | Must |
| F-AUTH-6 | Owner can add and remove passkeys with a passkey approval | Must |
| F-AUTH-7 | Owner can sign out current session or all sessions | Must |
| F-AUTH-8 | Auth endpoints are rate-limited (8 failures per IP per 15 minutes) | Must |
| F-AUTH-9 | Unauthenticated page requests redirect to `/login`; unauthenticated APIs return 401, except public share pages, share media, share thumbnails, and share PIN unlock | Must |

### 5.2 Upload

| ID | Requirement | Priority |
| --- | --- | --- |
| F-UP-1 | Accept images and videos by MIME type or known extension | Must |
| F-UP-2 | Reject other file types in the client and on authorize | Must |
| F-UP-3 | Maximum file size 10 GiB | Must |
| F-UP-4 | Files smaller than 100 MiB use B2 simple upload; larger files use 10 MiB parts | Must |
| F-UP-5 | Object keys are `YYYY-MM-DD/{timestamp}-{sanitizedName}` using UTC upload date | Must |
| F-UP-6 | Capture time is read from EXIF when possible, else `lastModified`, else now | Must |
| F-UP-7 | Server verifies the stored object after upload (name and size) | Must |
| F-UP-8 | Incomplete large uploads can be cancelled | Must |
| F-UP-9 | Legacy `POST /api/upload` returns 410; uploads no longer go through the app body | Must |
| F-UP-10 | Queue concurrency is 5 | Should |

### 5.3 Gallery

| ID | Requirement | Priority |
| --- | --- | --- |
| F-GAL-1 | List uploaded objects from B2 (skip folders and non-upload actions) | Must |
| F-GAL-2 | Sort by `taken-at`, falling back to upload timestamp | Must |
| F-GAL-3 | Group by local calendar day and month; month rail navigation | Must |
| F-GAL-4 | “On this day” aggregates the same month-day across years | Must |
| F-GAL-5 | Previews are streamed through `/api/files/preview`, including byte-range requests for video playback | Must |
| F-GAL-20 | Gallery, On this day, and collection covers show small photo thumbnails from `/api/files/thumb` as tiles near the viewport; the lightbox still loads the original | Must |
| F-GAL-19 | Opening a gallery file shows a lightbox on the same page, with previous, next, keyboard, and swipe | Must |
| F-GAL-6 | Listing failures show an error, not an empty gallery | Must |
| F-GAL-7 | Owner can create named collections and add gallery files to them | Must |
| F-GAL-8 | Collections appear as folders on Files and never create B2 prefixes | Must |
| F-GAL-9 | Owner can remove a file from a collection, rename a collection, or delete a collection without deleting media | Must |
| F-GAL-21 | Owner can choose which collection member appears as the folder cover | Must |
| F-GAL-10 | Owner can create a share link for one file with expiry of 1 day, 7 days, 30 days, 1 year, never, or a custom date and time | Must |
| F-GAL-22 | Owner can create one share link for a collection; visitors see the current members without signing in or listing the gallery | Must |
| F-GAL-11 | Anyone with a valid share link can view that file or collection without signing in; expired or turned-off links stop working | Must |
| F-GAL-16 | Owner can optionally require a 4–8 digit PIN on a share link; visitors must enter it before the file is shown | Must |
| F-GAL-18 | PIN unlock is protected against automated retries: signed challenge, honeypot, and 5 failed attempts per IP per share per hour | Must |
| F-GAL-17 | Owner can see whether a share link was opened, when, and from which device and IP | Must |
| F-GAL-12 | Owner can search the gallery by file name and filter by type (photos or videos) and capture year | Must |
| F-GAL-13 | Owner can switch the gallery between a list and a thumbnail grid | Must |
| F-GAL-14 | Owner can download the original photo or video from the file menu | Must |
| F-GAL-15 | Owner can select gallery files with a per-file checkbox, see the selected count, clear the selection, add the selection to a collection, download the selection, and delete the selected originals from B2 after confirmation | Must |

### 5.4 Explicit non-goals (current version)

- Multi-user accounts or roles
- Public CDN URLs or a public B2 bucket
- Renaming objects from the UI
- Trash with delayed permanent delete
- Maps or editing
- Background native iOS backup
- Server-side video transcoding

## 6. Non-functional requirements

| ID | Requirement |
| --- | --- |
| N-1 | Mobile-first layout with safe-area padding and a sticky action bar |
| N-2 | Security headers: CSP, frame deny, nosniff, referrer none, HSTS in production |
| N-3 | Search engines instructed not to index (`robots: noindex`) |
| N-4 | Secrets stay in environment variables; `.env*` files are gitignored except `.env.example` |
| N-5 | Production on Vercel must use hosted Turso, not a local SQLite file |
| N-6 | App Router caching must not leak per-user data across requests (session reads use `io()`) |

## 7. Constraints

- Single owner identity stored as `meta.owner_user_id`.
- B2 is the system of record for media. The SQL database does not store file rows; it may store collection membership keys and share-link hashes.
- WebAuthn origin and RP ID must match the deployed hostname.
- Direct uploads require the browser to reach Backblaze hosts allowed by CSP.

## 8. Acceptance (current release)

- Owner can set up, sign in, upload photos/videos, browse in list or grid view, search and filter, preview in a lightbox, download an original, add selected files to a collection, choose a collection cover, download selected originals, delete selected originals, share a file or a collection, add a device, rotate codes, and sign out.
- Signed-out visitors are redirected or receive 401, except when opening a valid share link.
- Unit, component, and Playwright suites cover auth, upload authorization, listing, search and filters, collections, share links, and error states.
