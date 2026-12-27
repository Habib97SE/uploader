"use client"

import { useEffect, useRef, useState } from "react"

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
import {
  SHARE_PIN_MAX_LENGTH,
  digitsOnlySharePin,
  isSharePin,
} from "@/features/shares/lib/pin"
import type { CreatedShare, ShareSummary } from "@/features/shares/lib/types"
import {
  ShareLinkItem,
  expiryLabel,
} from "@/features/shares/components/share-link-item"
import { displayFileName } from "@/features/files/lib/display"

const EXPIRY_OPTIONS: { id: SharePreset; label: string }[] = [
  { id: "1d", label: "1 day" },
  { id: "7d", label: "7 days" },
  { id: "30d", label: "30 days" },
  { id: "1y", label: "1 year" },
  { id: "never", label: "Never" },
  { id: "custom", label: "Custom" },
]

type ShareLinkDialogProps = {
  fileName?: string
  collectionId?: string
  collectionName?: string
  open: boolean
  onOpenChange: (open: boolean) => void
}

function toDateTimeLocalValue(date: Date) {
  const pad = (value: number) => String(value).padStart(2, "0")
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`
}

export function ShareLinkDialog({
  fileName,
  collectionId,
  collectionName,
  open,
  onOpenChange,
}: ShareLinkDialogProps) {
  const [preset, setPreset] = useState<SharePreset>("7d")
  const [customValue, setCustomValue] = useState("")
  const [pinEnabled, setPinEnabled] = useState(false)
  const [createdPin, setCreatedPin] = useState("")
  const pinInputRef = useRef<HTMLInputElement>(null)
  const [shares, setShares] = useState<ShareSummary[]>([])
  const [created, setCreated] = useState<CreatedShare | null>(null)
  const [shareUrl, setShareUrl] = useState("")
  const [copied, setCopied] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [pending, setPending] = useState(false)
  const [loading, setLoading] = useState(true)
  const label = collectionId
    ? collectionName || "this collection"
    : displayFileName(fileName ?? "")
  const listUrl = collectionId
    ? `/api/shares?collectionId=${encodeURIComponent(collectionId)}`
    : `/api/shares?fileName=${encodeURIComponent(fileName ?? "")}`

  useEffect(() => {
    if (!open) return

    let cancelled = false

    sharesFetch(listUrl)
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
  }, [listUrl, open])

  function currentPin() {
    return digitsOnlySharePin(pinInputRef.current?.value ?? "")
  }

  async function createLink() {
    const pin = pinEnabled ? currentPin() : ""
    if (pinEnabled && !isSharePin(pin)) {
      setError("PIN must be 4 to 8 digits")
      return
    }

    setPending(true)
    setError(null)
    setCopied(false)
    try {
      const response = await sharesFetch("/api/shares", {
        method: "POST",
        body: JSON.stringify({
          ...(collectionId ? { collectionId } : { fileName }),
          preset,
          expiresAt:
            preset === "custom" ? new Date(customValue).getTime() : undefined,
          pin: pinEnabled ? pin : undefined,
        }),
      })
      const data = (await response.json()) as { share: CreatedShare }
      setCreated(data.share)
      setCreatedPin(pinEnabled ? pin : "")
      setShareUrl(`${window.location.origin}${data.share.path}`)
      setShares((current) => [data.share, ...current])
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
        setCreatedPin("")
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

  const otherShares = shares.filter((share) => share.id !== created?.id)

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Share link</DialogTitle>
          <DialogDescription>
            {collectionId
              ? `Anyone with the link can view ${label} until it expires. The gallery stays private. A PIN is optional.`
              : `Anyone with the link can view ${label} until it expires. A PIN is optional.`}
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
          <label className="flex h-11 cursor-pointer items-center gap-2 text-sm">
            <input
              type="checkbox"
              className="size-4"
              checked={pinEnabled}
              disabled={pending}
              onChange={(event) => {
                setPinEnabled(event.target.checked)
              }}
            />
            Require a PIN
          </label>
          {pinEnabled ? (
            <Input
              ref={pinInputRef}
              name="pin"
              type="password"
              inputMode="numeric"
              autoComplete="off"
              pattern="[0-9]*"
              maxLength={SHARE_PIN_MAX_LENGTH}
              className="h-11"
              aria-label="Share PIN"
              placeholder="4 to 8 digits"
              disabled={pending}
              onInput={(event) => {
                const input = event.currentTarget
                const next = digitsOnlySharePin(input.value)
                if (input.value !== next) input.value = next
              }}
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
              {created.pinRequired && createdPin ? (
                <Input
                  readOnly
                  value={createdPin}
                  className="h-11"
                  aria-label="PIN for this link"
                />
              ) : null}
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
          ) : otherShares.length > 0 ? (
            <ul className="space-y-2">
              {otherShares.map((share) => (
                <ShareLinkItem
                  key={share.id}
                  share={share}
                  pending={pending}
                  onTurnOff={(shareId) => {
                    void turnOff(shareId)
                  }}
                />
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
