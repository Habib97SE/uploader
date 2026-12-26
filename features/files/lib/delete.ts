export const MAX_DELETE_FILES = 100

export function parseDeleteFileNames(
  value: unknown
): { error: string } | { fileNames: string[] } {
  if (!Array.isArray(value) || value.length === 0) {
    return { error: "Select at least one file" }
  }
  if (value.length > MAX_DELETE_FILES) {
    return {
      error: `Delete at most ${MAX_DELETE_FILES} files at a time`,
    }
  }

  const fileNames: string[] = []
  const seen = new Set<string>()

  for (const item of value) {
    if (typeof item !== "string") {
      return { error: "Missing file name" }
    }
    if (seen.has(item)) continue
    seen.add(item)
    fileNames.push(item)
  }

  return { fileNames }
}
