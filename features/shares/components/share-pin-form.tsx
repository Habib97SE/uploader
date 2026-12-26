"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { sharesFetch } from "@/features/shares/lib/client"
import { SHARE_PIN_MAX_LENGTH } from "@/features/shares/lib/pin"
import { isShareToken } from "@/features/shares/lib/tokens"

type SharePinFormProps = {
  token: string
}

export function SharePinForm({ token }: SharePinFormProps) {
  const router = useRouter()
  const [pin, setPin] = useState("")
  const [error, setError] = useState<string | null>(null)
  const [pending, setPending] = useState(false)

  async function unlock() {
    if (!isShareToken(token)) {
      setError("This share link is no longer available")
      return
    }

    setPending(true)
    setError(null)
    try {
      await sharesFetch(`/api/shares/${token}/unlock`, {
        method: "POST",
        body: JSON.stringify({ pin }),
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
        void unlock()
      }}
    >
      <div>
        <h1 className="font-heading text-lg font-semibold tracking-tight">
          This shared file is locked
        </h1>
        <p className="text-sm text-muted-foreground">
          Enter the PIN the owner shared with you.
        </p>
      </div>
      <Input
        type="password"
        inputMode="numeric"
        autoComplete="one-time-code"
        pattern="[0-9]*"
        maxLength={SHARE_PIN_MAX_LENGTH}
        value={pin}
        onChange={(event) => setPin(event.target.value.replace(/\D/g, ""))}
        className="h-11"
        aria-label="Share PIN"
        disabled={pending}
      />
      <Button
        type="submit"
        className="h-11 w-full cursor-pointer touch-manipulation"
        disabled={pending || pin.length < 4}
      >
        Unlock
      </Button>
      {error ? <p className="text-sm text-destructive">{error}</p> : null}
    </form>
  )
}
