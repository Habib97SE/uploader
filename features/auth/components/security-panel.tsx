"use client"

import { startRegistration } from "@simplewebauthn/browser"
import { useState } from "react"
import { useRouter } from "next/navigation"

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"

type Passkey = {
  id: string
  name: string
  createdAt: number
  lastUsedAt: number | null
}

async function readError(response: Response) {
  const data = (await response.json().catch(() => null)) as { error?: string } | null
  return data?.error || "Something went wrong"
}

function formatWhen(timestamp: number | null) {
  if (!timestamp) return "Never used"
  return new Intl.DateTimeFormat("en", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(timestamp))
}

export function SecurityPanel({
  initialPasskeys,
}: {
  initialPasskeys: Passkey[]
}) {
  const router = useRouter()
  const [passkeys, setPasskeys] = useState<Passkey[]>(initialPasskeys)
  const [recoveryCodes, setRecoveryCodes] = useState<string[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function loadPasskeys() {
    const response = await fetch("/api/auth/passkeys")
    if (!response.ok) throw new Error(await readError(response))
    const data = (await response.json()) as { passkeys: Passkey[] }
    setPasskeys(data.passkeys)
  }

  async function addPasskey() {
    setBusy(true)
    setError(null)
    try {
      const optionsResponse = await fetch("/api/auth/register/options", {
        method: "POST",
      })
      if (!optionsResponse.ok) throw new Error(await readError(optionsResponse))
      const optionsJSON = await optionsResponse.json()
      const attestation = await startRegistration({ optionsJSON })
      const verifyResponse = await fetch("/api/auth/register/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(attestation),
      })
      if (!verifyResponse.ok) throw new Error(await readError(verifyResponse))
      await loadPasskeys()
    } catch (caught) {
      setError(
        caught instanceof Error ? caught.message : "Could not add that device"
      )
    } finally {
      setBusy(false)
    }
  }

  async function rotateCodes() {
    setBusy(true)
    setError(null)
    try {
      const response = await fetch("/api/auth/recovery", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rotate: true }),
      })
      if (!response.ok) throw new Error(await readError(response))
      const data = (await response.json()) as { recoveryCodes: string[] }
      setRecoveryCodes(data.recoveryCodes)
    } catch (caught) {
      setError(
        caught instanceof Error ? caught.message : "Could not create recovery codes"
      )
    } finally {
      setBusy(false)
    }
  }

  async function signOut(all = false) {
    setBusy(true)
    setError(null)
    try {
      const response = await fetch("/api/auth/logout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ all }),
      })
      if (!response.ok) throw new Error(await readError(response))
      router.replace("/login")
      router.refresh()
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not sign out")
      setBusy(false)
    }
  }

  return (
    <div className="space-y-4">
      {error ? (
        <Alert variant="destructive">
          <AlertTitle>Security action failed</AlertTitle>
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle>Your devices</CardTitle>
          <CardDescription>
            Add a passkey on each device you own. Face ID or Touch ID unlocks it.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <ul className="space-y-2">
            {passkeys.map((passkey) => (
              <li
                key={passkey.id}
                className="rounded-xl bg-muted px-3 py-2 text-sm"
              >
                <p className="font-medium">{passkey.name}</p>
                <p className="text-xs text-muted-foreground">
                  Added {formatWhen(passkey.createdAt)} · {formatWhen(passkey.lastUsedAt)}
                </p>
              </li>
            ))}
          </ul>
          <Button
            className="h-11 w-full cursor-pointer touch-manipulation"
            disabled={busy}
            onClick={() => void addPasskey()}
          >
            Add this device
          </Button>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Recovery codes</CardTitle>
          <CardDescription>
            Create a new set if the old codes are lost. Older unused codes stop working.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {recoveryCodes ? (
            <ul className="grid gap-2 font-mono text-sm">
              {recoveryCodes.map((code) => (
                <li key={code} className="rounded-lg bg-muted px-3 py-2">
                  {code}
                </li>
              ))}
            </ul>
          ) : null}
          <Button
            variant="outline"
            className="h-11 w-full cursor-pointer touch-manipulation"
            disabled={busy}
            onClick={() => void rotateCodes()}
          >
            Create new recovery codes
          </Button>
        </CardContent>
      </Card>

      <div className="grid gap-2 sm:grid-cols-2">
        <Button
          variant="outline"
          className="h-11 cursor-pointer touch-manipulation"
          disabled={busy}
          onClick={() => void signOut(false)}
        >
          Sign out
        </Button>
        <Button
          variant="destructive"
          className="h-11 cursor-pointer touch-manipulation"
          disabled={busy}
          onClick={() => void signOut(true)}
        >
          Sign out all devices
        </Button>
      </div>
    </div>
  )
}
