"use client"

import {
  formatMonthHeading,
  formatMonthRailLabel,
} from "@/features/files/lib/display"

type MonthRailProps = {
  monthKeys: string[]
}

export function MonthRail({ monthKeys }: MonthRailProps) {
  if (monthKeys.length === 0) return null

  return (
    <nav
      aria-label="Jump to month"
      className="fixed top-1/2 right-[max(0.4rem,env(safe-area-inset-right))] z-20 flex max-h-[70vh] -translate-y-1/2 flex-col gap-1 overflow-y-auto rounded-full border border-primary/15 bg-background/90 px-1 py-2 shadow-sm backdrop-blur-md"
    >
      {monthKeys.map((monthKey) => (
        <button
          key={monthKey}
          type="button"
          title={formatMonthHeading(monthKey)}
          aria-label={formatMonthHeading(monthKey)}
          className="flex min-h-9 min-w-9 cursor-pointer flex-col items-center justify-center rounded-full px-1.5 text-[10px] font-medium text-primary touch-manipulation hover:bg-primary/10"
          onClick={() => {
            document
              .getElementById(`month-${monthKey}`)
              ?.scrollIntoView({ behavior: "smooth", block: "start" })
          }}
        >
          <span>{formatMonthRailLabel(monthKey)}</span>
          <span className="text-[9px] text-muted-foreground">
            {monthKey.slice(2, 4)}
          </span>
        </button>
      ))}
    </nav>
  )
}
