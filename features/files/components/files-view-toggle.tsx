"use client"

import { LayoutGrid, List } from "lucide-react"
import { usePathname, useRouter } from "next/navigation"

import { Button } from "@/components/ui/button"
import {
  fileFiltersHref,
  type FileFilters,
  type FileView,
} from "@/features/files/lib/filter"

const VIEW_OPTIONS: { id: FileView; label: string; icon: typeof List }[] = [
  { id: "list", label: "List view", icon: List },
  { id: "grid", label: "Grid view", icon: LayoutGrid },
]

type FilesViewToggleProps = {
  view: FileView
  filters: FileFilters
}

export function FilesViewToggle({ view, filters }: FilesViewToggleProps) {
  const router = useRouter()
  const pathname = usePathname()

  function setView(next: FileView) {
    if (next === view) return
    router.replace(fileFiltersHref(pathname, filters, next), { scroll: false })
  }

  return (
    <div
      role="group"
      aria-label="View"
      className="flex gap-1 rounded-lg bg-muted p-1"
    >
      {VIEW_OPTIONS.map((option) => {
        const Icon = option.icon
        const selected = view === option.id

        return (
          <Button
            key={option.id}
            type="button"
            size="icon"
            variant={selected ? "default" : "ghost"}
            className="size-11 cursor-pointer touch-manipulation"
            aria-label={option.label}
            aria-pressed={selected}
            onClick={() => setView(option.id)}
          >
            <Icon />
          </Button>
        )
      })}
    </div>
  )
}
