import "server-only"

import { BackblazeB2Storage } from "@/lib/storage/backblaze-b2"
import type { BucketStorage } from "@/lib/storage/types"

// Switch providers by importing a different BucketStorage class here.
export const storage: BucketStorage = new BackblazeB2Storage()

export type {
  BucketStorage,
  LargeUploadRequest,
  LargeUploadStart,
  SimpleUploadTarget,
  StoredFile,
  UploadedFile,
  UploadedFileInfo,
} from "@/lib/storage/types"

export {
  buildObjectKey,
  isSafeObjectKey,
  sanitizeFileName,
} from "@/lib/storage/keys"
