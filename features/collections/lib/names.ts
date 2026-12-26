export const COLLECTION_NAME_MAX = 60

export function normalizeCollectionName(value: unknown) {
  if (typeof value !== "string") return null
  const name = value.trim().replace(/\s+/g, " ")
  if (name.length < 1 || name.length > COLLECTION_NAME_MAX) return null
  return name
}

export function collectionNameKey(name: string) {
  return name.toLocaleLowerCase("en")
}

export function isCollectionId(value: string) {
  return /^[A-Za-z0-9_-]{8,64}$/.test(value)
}
