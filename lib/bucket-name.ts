import "server-only"

export function getBucketDisplayName() {
  return process.env.BLACKBLAZE_BUCKET_NAME || "Backblaze B2"
}
