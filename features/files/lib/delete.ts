import {
  MAX_SELECTED_FILES,
  parseSelectedFileNames,
} from "@/features/files/lib/selection"

export const MAX_DELETE_FILES = MAX_SELECTED_FILES

export function parseDeleteFileNames(
  value: unknown
): { error: string } | { fileNames: string[] } {
  return parseSelectedFileNames(
    value,
    `Delete at most ${MAX_DELETE_FILES} files at a time`
  )
}
