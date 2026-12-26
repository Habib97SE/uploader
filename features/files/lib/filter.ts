import {
  displayFileName,
  fileYearKey,
  isImageContent,
  isVideoContent,
} from "@/features/files/lib/display"
import type { StoredFile } from "@/features/files/lib/types"

export const FILE_FILTER_QUERY_MAX = 100
export const FILE_FILTER_EMPTY_MESSAGE =
  "No photos or videos match these filters."

export type FileTypeFilter = "all" | "photo" | "video"
export type FileView = "list" | "grid"

export type FileFilters = {
  query: string
  type: FileTypeFilter
  year: string
}

export type FileSearchParams = {
  [key: string]: string | string[] | undefined
}

export const EMPTY_FILE_FILTERS: FileFilters = {
  query: "",
  type: "all",
  year: "all",
}

function firstParam(value: string | string[] | undefined) {
  if (Array.isArray(value)) return value[0] ?? ""
  return value ?? ""
}

function normalizeQuery(value: string) {
  return value.trim().slice(0, FILE_FILTER_QUERY_MAX)
}

export function parseFileFilters(
  searchParams: FileSearchParams = {}
): FileFilters {
  const query = normalizeQuery(firstParam(searchParams.q))
  const typeParam = firstParam(searchParams.type)
  const type: FileTypeFilter =
    typeParam === "photo" || typeParam === "video" ? typeParam : "all"
  const yearParam = firstParam(searchParams.year)
  const year =
    yearParam === "Unknown year" || /^\d{4}$/.test(yearParam)
      ? yearParam
      : "all"

  return { query, type, year }
}

export function parseFileView(
  searchParams: FileSearchParams = {}
): FileView {
  return firstParam(searchParams.view) === "grid" ? "grid" : "list"
}

export function isFileFilterActive(filters: FileFilters) {
  return (
    filters.query !== "" || filters.type !== "all" || filters.year !== "all"
  )
}

export function fileFiltersHref(
  pathname: string,
  filters: FileFilters,
  view: FileView = "list"
) {
  const params = new URLSearchParams()
  if (filters.query) params.set("q", filters.query)
  if (filters.type !== "all") params.set("type", filters.type)
  if (filters.year !== "all") params.set("year", filters.year)
  if (view === "grid") params.set("view", "grid")
  const search = params.toString()
  return search ? `${pathname}?${search}` : pathname
}

export function matchesFileName(file: StoredFile, query: string) {
  if (!query) return true
  const needle = query.toLowerCase()
  return (
    displayFileName(file.fileName).toLowerCase().includes(needle) ||
    file.fileName.toLowerCase().includes(needle)
  )
}

export function filterFiles(files: StoredFile[], filters: FileFilters) {
  return files.filter((file) => {
    if (!matchesFileName(file, filters.query)) return false
    if (filters.type === "photo" && !isImageContent(file)) return false
    if (filters.type === "video" && !isVideoContent(file)) return false
    if (filters.year !== "all" && fileYearKey(file) !== filters.year) {
      return false
    }
    return true
  })
}

export function describeFilteredFiles(
  visibleCount: number,
  totalCount: number,
  filters: FileFilters,
  idleDescription: string
) {
  if (!isFileFilterActive(filters)) return idleDescription
  if (visibleCount === 1) {
    return `Showing 1 of ${totalCount} photos and videos.`
  }
  return `Showing ${visibleCount} of ${totalCount} photos and videos.`
}
