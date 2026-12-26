"use client"

import { useEffect, useState } from "react"

import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { sharesFetch } from "@/features/shares/lib/client"
import type { SharePreset } from "@/features/shares/lib/expiry"
import type { CreatedShare, ShareSummary } from "@/features/shares/lib/types"
import { displayFileName, formatUploadedAt } from "@/features/files/lib/display"

const EXPIRY_OPTIONS: { id: SharePreset; label: string }[] = [
  { id: "1d", label: "1 day" },
  { id: "7d", label: "7 days" },
  { id: "30d", label: "30 days" },
  { id: "1y", label: "1 year" },
  { id: "never", label: "Never" },
  { id: "custom", label: "Custom" },
]

type ShareLinkDialogProps = {
  fileName: string
  open: boolean
  onOpenChange: (open: boolean) => void
}

function toDateTimeLocalValue(date: Date) {
  const pad = (value: number) => String(value).padStart(2, "0")
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`
}

function expiryLabel(expiresAt: number | null) {
  if (expiresAt == null) return "Never expires"
  return `Expires ${formatUploadedAt(expiresAt)}`
}

export function ShareLinkDialog({
  fileName,
  open,
  onOpenChange,
}: ShareLinkDialogProps) {
  const [preset, setPreset] = useState<SharePreset>("7d")
  const [customValue, setCustomValue] = useState("")
  const [shares, setShares] = useState<ShareSummary[]>([])
  const [created, setCreated] = useState<CreatedShare | null>(null)
  const [shareUrl, setShareUrl] = useState("")
  const [copied, setCopied] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [pending, setPending] = useState(false)
  const [loading, setLoading] = useState(true)
  const label = displayFileName(fileName)

  useEffect(() => {
    if (!open) return

    let cancelled = false

    sharesFetch(`/api/shares?fileName=${encodeURIComponent(fileName)}`)
      .then(async (response) => {
        const data = (await response.json()) as { shares: ShareSummary[] }
        if (!cancelled) setShares(data.shares)
      })
      .catch((caught: unknown) => {
        if (!cancelled) {
          setError(
            caught instanceof Error
              ? caught.message
              : "Could not load share links"
          )
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })

    return () => {
      cancelled = true
    }
  }, [fileName, open])

  async function createLink() {
    setPending(true)
    setError(null)
    setCopied(false)
    try {
      const response = await sharesFetch("/api/shares", {
        method: "POST",
        body: JSON.stringify({
          fileName,
          preset,
          expiresAt:
            preset === "custom" ? new Date(customValue).getTime() : undefined,
        }),
      })
      const data = (await response.json()) as { share: CreatedShare }
      setCreated(data.share)
      setShareUrl(`${window.location.origin}${data.share.path}`)
      setShares((current) => [
        {
          id: data.share.id,
          fileName: data.share.fileName,
          createdAt: data.share.createdAt,
          expiresAt: data.share.expiresAt,
        },
        ...current,
      ])
    } catch (caught) {
      setError(
        caught instanceof Error
          ? caught.message
          : "Could not create that share link"
      )
    } finally {
      setPending(false)
    }
  }

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(shareUrl)
      setCopied(true)
    } catch {
      setError("Could not copy that link")
    }
  }

  async function turnOff(shareId: string) {
    setPending(true)
    setError(null)
    try {
      await sharesFetch(`/api/shares/${shareId}`, { method: "DELETE" })
      setShares((current) => current.filter((share) => share.id !== shareId))
      if (created?.id === shareId) {
        setCreated(null)
        setShareUrl("")
      }
    } catch (caught) {
      setError(
        caught instanceof Error
          ? caught.message
          : "Could not turn off that share link"
      )
    } finally {
      setPending(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Share link</DialogTitle>
          <DialogDescription>
            Anyone with the link can view {label} until it expires.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-2">
            {EXPIRY_OPTIONS.map((option) => (
              <Button
                key={option.id}
                type="button"
                variant={preset === option.id ? "default" : "outline"}
                className="h-11 cursor-pointer touch-manipulation"
                aria-pressed={preset === option.id}
                disabled={pending}
                onClick={() => {
                  setPreset(option.id)
                  if (option.id === "custom" && !customValue) {
                    setCustomValue(
                      toDateTimeLocalValue(
                        new Date(Date.now() + 24 * 60 * 60 * 1000)
                      )
                    )
                  }
                }}
              >
                {option.label}
              </Button>
            ))}
          </div>
          {preset === "custom" ? (
            <Input
              type="datetime-local"
              value={customValue}
              min={customValue ? toDateTimeLocalValue(new Date()) : undefined}
              onChange={(event) => setCustomValue(event.target.value)}
              className="h-11"
              aria-label="Custom expiry date and time"
            />
          ) : null}
          <Button
            type="button"
            className="h-11 w-full cursor-pointer touch-manipulation"
            disabled={pending || (preset === "custom" && !customValue)}
            onClick={() => {
              void createLink()
            }}
          >
            Create link
          </Button>
          {created && shareUrl ? (
            <div className="space-y-2 rounded-xl bg-muted/50 p-3">
              <p className="text-xs text-muted-foreground">
                {expiryLabel(created.expiresAt)}
              </p>
              <Input
                readOnly
                value={shareUrl}
                className="h-11"
                aria-label="Shareable link"
              />
              <div className="flex flex-col gap-2 sm:flex-row">
                <Button
                  type="button"
                  variant="outline"
                  className="h-11 flex-1 cursor-pointer touch-manipulation"
                  onClick={() => {
                    void copyLink()
                  }}
                >
                  {copied ? "Copied" : "Copy link"}
                </Button>
                <Button
                  type="button"
                  variant="destructive"
                  className="h-11 flex-1 cursor-pointer touch-manipulation"
                  disabled={pending}
                  onClick={() => {
                    void turnOff(created.id)
                  }}
                >
                  Turn off this link
                </Button>
              </div>
            </div>
          ) : null}
          {loading ? (
            <p className="text-sm text-muted-foreground">Loading share links…</p>
          ) : shares.filter((share) => share.id !== created?.id).length > 0 ? (
            <ul className="space-y-2">
              {shares
                .filter((share) => share.id !== created?.id)
                .map((share) => (
                <li
                  key={share.id}
                  className="flex items-center justify-between gap-2 rounded-lg border px-3 py-2"
                >
                  <span className="text-xs text-muted-foreground">
                    {expiryLabel(share.expiresAt)}
                  </span>
                  <Button
                    type="button"
                    variant="ghost"
                    className="h-9 cursor-pointer touch-manipulation"
                    disabled={pending}
                    onClick={() => {
                      void turnOff(share.id)
                    }}
                  >
                    Turn off
                  </Button>
                </li>
              ))}
            </ul>
          ) : null}
          {error ? <p className="text-sm text-destructive">{error}</p> : null}
        </div>
        <DialogFooter showCloseButton />
      </DialogContent>
    </Dialog>
  )
}
