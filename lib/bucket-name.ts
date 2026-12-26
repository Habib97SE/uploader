import "server-only"

import { storage } from "@/lib/storage"

export function getBucketDisplayName() {
  return storage.getDisplayName()
}
