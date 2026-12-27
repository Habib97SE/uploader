"use client"

import { useEffect, useState } from "react"
import { useRouter } from "next/navigation"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { SHARE_PIN_MIN_WAIT_MS } from "@/features/shares/lib/challenge"
import { sharesFetch } from "@/features/shares/lib/client"
import {
  SHARE_PIN_MAX_LENGTH,
  digitsOnlySharePin,
  isSharePin,
} from "@/features/shares/lib/pin"
import { isShareToken } from "@/features/shares/lib/tokens"

type SharePinFormProps = {
  token: string
  challenge: string
}

function unlockFields(form: HTMLFormElement) {
  const data = new FormData(form)
  return {
    pin: digitsOnlySharePin(String(data.get("pin") ?? "")),
    challenge: String(data.get("challenge") ?? ""),
    website: String(data.get("website") ?? ""),
  }
}

export function SharePinForm({ token, challenge }: SharePinFormProps) {
  const router = useRouter()
  const [error, setError] = useState<string | null>(null)
  const [pending, setPending] = useState(false)
  const [ready, setReady] = useState(false)

  useEffect(() => {
    const timer = window.setTimeout(() => setReady(true), SHARE_PIN_MIN_WAIT_MS)
    return () => window.clearTimeout(timer)
  }, [challenge])

  async function unlock(fields: ReturnType<typeof unlockFields>) {
    if (!isShareToken(token)) {
      setError("This share link is no longer available")
      return
    }
    if (!isSharePin(fields.pin)) {
      setError("Enter the PIN for this link")
      return
    }

    setPending(true)
    setError(null)
    try {
      await sharesFetch(`/api/shares/${token}/unlock`, {
        method: "POST",
        body: JSON.stringify(fields),
      })
      router.refresh()
    } catch (caught) {
      setError(
        caught instanceof Error ? caught.message : "Could not unlock that share link"
      )
    } finally {
      setPending(false)
    }
  }

  return (
    <form
      className="space-y-3 rounded-xl bg-card p-4 ring-1 ring-foreground/10"
      onSubmit={(event) => {
        event.preventDefault()
        if (!ready) return
        void unlock(unlockFields(event.currentTarget))
      }}
    >
      <div>
        <h1 className="font-heading text-lg font-semibold tracking-tight">
          This shared link is locked
        </h1>
        <p className="text-sm text-muted-foreground">
          Enter the PIN the owner shared with you.
        </p>
      </div>
      <input type="hidden" name="challenge" value={challenge} />
      <input
        name="website"
        type="text"
        tabIndex={-1}
        autoComplete="off"
        aria-hidden="true"
        className="absolute -left-[9999px] h-0 w-0 overflow-hidden"
      />
      <Input
        name="pin"
        type="password"
        inputMode="numeric"
        autoComplete="one-time-code"
        pattern="[0-9]*"
        maxLength={SHARE_PIN_MAX_LENGTH}
        className="h-11"
        aria-label="Share PIN"
        disabled={pending}
        onInput={(event) => {
          const input = event.currentTarget
          const next = digitsOnlySharePin(input.value)
          if (input.value !== next) input.value = next
        }}
      />
      <Button
        type="submit"
        className="h-11 w-full cursor-pointer touch-manipulation"
        disabled={pending || !ready}
      >
        Unlock
      </Button>
      {error ? <p className="text-sm text-destructive">{error}</p> : null}
    </form>
  )
}
