import { timestampFromUnknown } from "@/lib/taken-at"

export function resolveClientTakenAt(
  takenAt: unknown,
  lastModified: unknown
) {
  const fromClient = timestampFromUnknown(takenAt)
  if (fromClient) return fromClient

  const fromLastModified = timestampFromUnknown(
    typeof lastModified === "string" ? Number(lastModified) : lastModified
  )
  if (fromLastModified) return fromLastModified

  return Date.now()
}
