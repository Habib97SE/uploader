import Link from "next/link"

import { Badge } from "@/components/ui/badge"
import { cn } from "cn"

type AppHeaderProps = {
  /** Omit in anything sent before the session is checked, such as a fallback. */
  bucketName?: string
  current: "upload" | "files" | "security"
}

export function AppHeader({ bucketName, current }: AppHeaderProps) {
  return (
    <header className="sticky top-0 z-20 border-b bg-background/90 px-4 pt-[max(0.75rem,env(safe-area-inset-top))] pb-3 backdrop-blur-md">
      <div className="mx-auto flex w-full max-w-3xl flex-col gap-3">
        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="text-xs font-medium text-primary">Uploader</p>
            <h1 className="font-heading text-lg font-semibold tracking-tight">
              Gallery backup
            </h1>
          </div>
          {bucketName ? (
            <Badge
              variant="secondary"
              className="max-w-[55%] truncate bg-primary/10 text-primary"
            >
              {bucketName}
            </Badge>
          ) : null}
        </div>
        <nav className="grid grid-cols-3 gap-2" aria-label="App">
          <NavLink href="/" active={current === "upload"}>
            Upload
          </NavLink>
          <NavLink href="/files" active={current === "files"}>
            Files
          </NavLink>
          <NavLink href="/security" active={current === "security"}>
            Security
          </NavLink>
        </nav>
      </div>
    </header>
  )
}

function NavLink({
  href,
  active,
  children,
}: {
  href: string
  active: boolean
  children: string
}) {
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={cn(
        "flex h-11 items-center justify-center rounded-xl text-sm font-medium touch-manipulation",
        active
          ? "bg-primary text-primary-foreground"
          : "bg-primary/10 text-primary hover:bg-primary/15"
      )}
    >
      {children}
    </Link>
  )
}
