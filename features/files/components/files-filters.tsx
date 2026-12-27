"use client"

import { useEffect, useRef, useState } from "react"
import { usePathname, useRouter } from "next/navigation"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import {
  EMPTY_FILE_FILTERS,
  fileFiltersHref,
  isFileFilterActive,
  type FileFilters,
  type FileTypeFilter,
  type FileView,
} from "@/features/files/lib/filter"

const TYPE_OPTIONS: { id: FileTypeFilter; label: string }[] = [
  { id: "all", label: "All" },
  { id: "photo", label: "Photos" },
  { id: "video", label: "Videos" },
]

type FilesFiltersProps = {
  filters: FileFilters
  years: string[]
  view?: FileView
}

export function FilesFilters({
  filters,
  years,
  view = "list",
}: FilesFiltersProps) {
  const router = useRouter()
  const pathname = usePathname()
  const inputRef = useRef<HTMLInputElement>(null)
  const [query, setQuery] = useState(filters.query)
  const [type, setType] = useState(filters.type)
  const [year, setYear] = useState(filters.year)

  function currentQuery() {
    return (inputRef.current?.value ?? query).trim()
  }

  function syncQueryFromInput() {
    const next = inputRef.current?.value ?? ""
    setQuery((current) => (current === next ? current : next))
  }

  useEffect(() => {
    const input = inputRef.current
    const sync = () => syncQueryFromInput()
    input?.addEventListener("input", sync)
    const interval = window.setInterval(sync, 100)
    sync()

    return () => {
      input?.removeEventListener("input", sync)
      window.clearInterval(interval)
    }
  }, [])

  useEffect(() => {
    const timeout = window.setTimeout(() => {
      const nextQuery = (inputRef.current?.value ?? query).trim()
      if (nextQuery === filters.query) return
      router.replace(
        fileFiltersHref(
          pathname,
          {
            query: nextQuery,
            type,
            year,
          },
          view
        ),
        { scroll: false }
      )
    }, 200)

    return () => window.clearTimeout(timeout)
  }, [filters.query, pathname, query, router, type, view, year])

  function replaceFilters(next: FileFilters) {
    setQuery(next.query)
    setType(next.type)
    setYear(next.year)
    if (inputRef.current) inputRef.current.value = next.query
    router.replace(fileFiltersHref(pathname, next, view), { scroll: false })
  }

  function clearFilters() {
    replaceFilters(EMPTY_FILE_FILTERS)
  }

  return (
    <form
      role="search"
      className="flex flex-col gap-3"
      onSubmit={(event) => event.preventDefault()}
    >
      <label className="flex flex-col gap-1.5 text-sm font-medium">
        Name
        <Input
          ref={inputRef}
          type="search"
          defaultValue={filters.query}
          onChange={syncQueryFromInput}
          onInput={syncQueryFromInput}
          placeholder="Search by name"
          autoComplete="off"
          className="h-10"
        />
      </label>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
        <div className="flex flex-col gap-1.5">
          <p className="text-sm font-medium">Type</p>
          <div
            role="group"
            aria-label="Type"
            className="grid grid-cols-3 gap-1 rounded-lg bg-muted p-1"
          >
            {TYPE_OPTIONS.map((option) => (
              <Button
                key={option.id}
                type="button"
                variant={type === option.id ? "default" : "ghost"}
                className="h-9 cursor-pointer touch-manipulation"
                aria-pressed={type === option.id}
                onClick={() =>
                  replaceFilters({
                    query: currentQuery(),
                    type: option.id,
                    year,
                  })
                }
              >
                {option.label}
              </Button>
            ))}
          </div>
        </div>
        <label className="flex min-w-0 flex-1 flex-col gap-1.5 text-sm font-medium">
          Year
          <select
            value={year}
            onChange={(event) =>
              replaceFilters({
                query: currentQuery(),
                type,
                year: event.target.value,
              })
            }
            className="h-10 w-full rounded-lg border border-input bg-transparent px-2.5 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 md:text-sm dark:bg-input/30"
          >
            <option value="all">All years</option>
            {years.map((item) => (
              <option key={item} value={item}>
                {item}
              </option>
            ))}
          </select>
        </label>
      </div>
      {isFileFilterActive({ query: query.trim(), type, year }) ? (
        <div>
          <Button
            type="button"
            variant="outline"
            className="h-9 cursor-pointer touch-manipulation"
            onClick={clearFilters}
          >
            Clear filters
          </Button>
        </div>
      ) : null}
    </form>
  )
}
