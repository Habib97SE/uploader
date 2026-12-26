import { Suspense } from "react"
import type { Metadata } from "next"

import { ShareViewer } from "@/features/shares/components/share-viewer"

type SharePageProps = {
  params: Promise<{ token: string }>
}

export const metadata: Metadata = {
  title: "Shared file",
  robots: {
    index: false,
    follow: false,
  },
}

async function SharePageContent({ params }: SharePageProps) {
  const { token } = await params
  return <ShareViewer token={token} />
}

export default function SharePage({ params }: SharePageProps) {
  return (
    <div className="flex min-h-full flex-1 flex-col">
      <header className="border-b px-4 pt-[max(0.75rem,env(safe-area-inset-top))] pb-3">
        <div className="mx-auto w-full max-w-3xl">
          <p className="text-xs font-medium text-primary">Uploader</p>
          <p className="font-heading text-lg font-semibold tracking-tight">
            Shared file
          </p>
        </div>
      </header>
      <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-4 px-4 py-4 sm:px-6 sm:py-6">
        <Suspense
          fallback={
            <div className="rounded-xl bg-card p-4 text-sm text-muted-foreground ring-1 ring-foreground/10">
              Loading shared file…
            </div>
          }
        >
          <SharePageContent params={params} />
        </Suspense>
      </main>
    </div>
  )
}
