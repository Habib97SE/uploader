import { Button } from "@/components/ui/button"
import type { ShareSummary } from "@/features/shares/lib/types"
import { formatUploadedAt } from "@/features/files/lib/display"

function expiryLabel(expiresAt: number | null) {
  if (expiresAt == null) return "Never expires"
  return `Expires ${formatUploadedAt(expiresAt)}`
}

function accessLabel(share: ShareSummary) {
  if (!share.openCount) return "Never opened"
  const times =
    share.openCount === 1 ? "Opened once" : `Opened ${share.openCount} times`
  if (share.lastOpenedAt == null) return times
  return `${times} · last ${formatUploadedAt(share.lastOpenedAt)}`
}

type ShareLinkItemProps = {
  share: ShareSummary
  pending: boolean
  onTurnOff: (shareId: string) => void
}

export function ShareLinkItem({
  share,
  pending,
  onTurnOff,
}: ShareLinkItemProps) {
  return (
    <li className="space-y-2 rounded-lg border px-3 py-2">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs text-muted-foreground">
          {expiryLabel(share.expiresAt)}
          {share.pinRequired ? " · PIN required" : ""}
        </span>
        <Button
          type="button"
          variant="ghost"
          className="h-9 cursor-pointer touch-manipulation"
          disabled={pending}
          onClick={() => onTurnOff(share.id)}
        >
          Turn off
        </Button>
      </div>
      <p className="text-xs text-muted-foreground">{accessLabel(share)}</p>
      {share.accesses?.length ? (
        <ul className="space-y-1">
          {share.accesses.map((access) => (
            <li
              key={`${share.id}-${access.openedAt}-${access.ip ?? "ip"}`}
              className="text-xs text-muted-foreground"
            >
              {access.device}
              {access.ip ? ` · ${access.ip}` : ""} ·{" "}
              {formatUploadedAt(access.openedAt)}
            </li>
          ))}
        </ul>
      ) : null}
    </li>
  )
}

export { expiryLabel }
