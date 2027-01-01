import { Suspense } from "react"
import Link from "next/link"
import { io } from "next/cache"

import { AppHeader } from "@/components/app-header"
import { RequireAuth } from "@/features/auth/components/require-auth"
import { TrashBrowser } from "@/features/trash/components/trash-browser"
import { getTrashSnapshot } from "@/features/trash/server/trash"

async function TrashContents() {
  await io()
  const snapshot = await getTrashSnapshot()
  return <TrashBrowser {...snapshot} />
}

export default function TrashPage() {
  return (
    <div className="flex min-h-full flex-1 flex-col">
      <AppHeader current="files" />
      <main className="mx-auto w-full max-w-3xl space-y-4 px-4 py-6">
        <Link href="/files" className="text-sm underline">Back to files</Link>
        <h2 className="font-heading text-xl font-semibold">Trash</h2>
        <p className="text-sm text-muted-foreground">Restore files within 30 days. File share links stay turned off after restoration. Restored files return to their collections, including shared collections.</p>
        <Suspense fallback={<p>Loading trash…</p>}>
          <RequireAuth><TrashContents /></RequireAuth>
        </Suspense>
      </main>
    </div>
  )
}
