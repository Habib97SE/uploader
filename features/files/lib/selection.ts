export const MAX_SELECTED_FILES = 100

export function parseSelectedFileNames(
  value: unknown,
  tooManyMessage = `Select at most ${MAX_SELECTED_FILES} files at a time`
): { error: string } | { fileNames: string[] } {
  if (!Array.isArray(value) || value.length === 0) {
    return { error: "Select at least one file" }
  }
  if (value.length > MAX_SELECTED_FILES) {
    return { error: tooManyMessage }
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
