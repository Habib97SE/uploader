"use client"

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
import { RecoveryCodeList } from "@/features/auth/components/recovery-codes"
import {
  fetchWithConfirmation,
  finishPasskeyRegistration,
  readError,
  startPasskeyRegistration,
} from "@/features/auth/lib/client"

type Passkey = {
  id: string
  name: string
  createdAt: number
  lastUsedAt: number | null
}

type Session = {
  id: string
  name: string
  createdAt: number
  lastSeenAt: number
  current: boolean
}

type RegistrationOptions = Parameters<typeof finishPasskeyRegistration>[0]

function formatWhen(timestamp: number | null) {
  if (!timestamp) return "Never used"
  return new Intl.DateTimeFormat("en", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(timestamp))
}

export function SecurityPanel({
  initialPasskeys,
  initialSessions,
}: {
  initialPasskeys: Passkey[]
  initialSessions: Session[]
}) {
  const router = useRouter()
  const [passkeys, setPasskeys] = useState<Passkey[]>(initialPasskeys)
  const [sessions, setSessions] = useState<Session[]>(initialSessions)
  const [registration, setRegistration] =
    useState<RegistrationOptions | null>(null)
  const [recoveryCodes, setRecoveryCodes] = useState<string[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [confirmingId, setConfirmingId] = useState<string | null>(null)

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
      const started = await startPasskeyRegistration()
      // Safari allows one passkey prompt per tap. If the owner just confirmed
      // with one, creating the new passkey needs a second tap.
      if (started.confirmed) {
        setRegistration(started.optionsJSON)
        return
      }
      await finishPasskeyRegistration(started.optionsJSON)
      await loadPasskeys()
    } catch (caught) {
      setError(
        caught instanceof Error ? caught.message : "Could not add that device"
      )
    } finally {
      setBusy(false)
    }
  }

  async function createConfirmedPasskey(options: RegistrationOptions) {
    setBusy(true)
    setError(null)
    try {
      await finishPasskeyRegistration(options)
      await loadPasskeys()
    } catch (caught) {
      setError(
        caught instanceof Error ? caught.message : "Could not add that device"
      )
    } finally {
      setRegistration(null)
      setBusy(false)
    }
  }

  async function loadSessions() {
    const response = await fetch("/api/auth/sessions")
    if (!response.ok) throw new Error(await readError(response))
    const data = (await response.json()) as { sessions: Session[] }
    setSessions(data.sessions)
  }

  async function signOutDevice(id: string) {
    setBusy(true)
    setError(null)
    try {
      const response = await fetch("/api/auth/sessions", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id }),
      })
      // 404 means it is already signed out, which is what was asked for.
      if (!response.ok && response.status !== 404) {
        throw new Error(await readError(response))
      }
      await loadSessions()
    } catch (caught) {
      setError(
        caught instanceof Error
          ? caught.message
          : "Could not sign out that device"
      )
    } finally {
      setBusy(false)
    }
  }

  async function removePasskey(id: string) {
    setBusy(true)
    setError(null)
    try {
      const { response } = await fetchWithConfirmation(
        "/api/auth/passkeys",
        "DELETE",
        { id }
      )
      if (!response.ok) throw new Error(await readError(response))
      setConfirmingId(null)
      await Promise.all([loadPasskeys(), loadSessions()])
    } catch (caught) {
      setError(
        caught instanceof Error ? caught.message : "Could not remove that device"
      )
    } finally {
      setBusy(false)
    }
  }

  async function rotateCodes() {
    setBusy(true)
    setError(null)
    try {
      const { response } = await fetchWithConfirmation(
        "/api/auth/recovery",
        "POST",
        { rotate: true }
      )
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
                className="space-y-2 rounded-xl bg-muted px-3 py-2 text-sm"
              >
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-medium">{passkey.name}</p>
                    <p className="text-xs text-muted-foreground">
                      Added {formatWhen(passkey.createdAt)} · {formatWhen(passkey.lastUsedAt)}
                    </p>
                  </div>
                  {passkeys.length > 1 && confirmingId !== passkey.id ? (
                    <Button
                      variant="ghost"
                      className="h-11 shrink-0 cursor-pointer touch-manipulation"
                      aria-label={`Remove ${passkey.name}, added ${formatWhen(passkey.createdAt)}`}
                      disabled={busy}
                      onClick={() => setConfirmingId(passkey.id)}
                    >
                      Remove
                    </Button>
                  ) : null}
                </div>
                {confirmingId === passkey.id ? (
                  <div className="space-y-2">
                    <p className="text-xs text-muted-foreground">
                      This passkey will stop working and every other device will be signed out.
                    </p>
                    <div className="grid grid-cols-2 gap-2">
                      <Button
                        variant="outline"
                        className="h-11 cursor-pointer touch-manipulation"
                        disabled={busy}
                        onClick={() => setConfirmingId(null)}
                      >
                        Keep
                      </Button>
                      <Button
                        variant="destructive"
                        className="h-11 cursor-pointer touch-manipulation"
                        disabled={busy}
                        onClick={() => void removePasskey(passkey.id)}
                      >
                        Remove passkey
                      </Button>
                    </div>
                  </div>
                ) : null}
              </li>
            ))}
          </ul>
          {registration ? (
            <div className="space-y-2" role="status">
              <p className="text-sm text-muted-foreground">
                Confirmed. Now create the passkey for this device.
              </p>
              <Button
                className="h-11 w-full cursor-pointer touch-manipulation"
                disabled={busy}
                onClick={() => void createConfirmedPasskey(registration)}
              >
                Create passkey
              </Button>
            </div>
          ) : (
            <Button
              className="h-11 w-full cursor-pointer touch-manipulation"
              disabled={busy}
              onClick={() => void addPasskey()}
            >
              Add this device
            </Button>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Where you’re signed in</CardTitle>
          <CardDescription>
            Sign out anything you don’t recognize, then review the passkeys above.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <ul className="space-y-2">
            {sessions.map((session) => (
              <li
                key={session.id}
                className="flex items-center justify-between gap-3 rounded-xl bg-muted px-3 py-2 text-sm"
              >
                <div className="min-w-0">
                  <p className="font-medium">
                    {session.name}
                    {session.current ? " (this session)" : ""}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    Signed in {formatWhen(session.createdAt)} · Last active {formatWhen(session.lastSeenAt)}
                  </p>
                </div>
                {session.current ? null : (
                  <Button
                    variant="ghost"
                    className="h-11 shrink-0 cursor-pointer touch-manipulation"
                    aria-label={`Sign out ${session.name}, signed in ${formatWhen(session.createdAt)}`}
                    disabled={busy}
                    onClick={() => void signOutDevice(session.id)}
                  >
                    Sign out
                  </Button>
                )}
              </li>
            ))}
          </ul>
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
          {recoveryCodes ? <RecoveryCodeList codes={recoveryCodes} /> : null}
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
