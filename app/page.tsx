import { Suspense } from "react"

import { AppHeader } from "@/components/app-header"
import { RequireAuth } from "@/features/auth/components/require-auth"
import { UploadDashboard } from "@/features/upload"

export default function Home() {
  const bucketName =
    process.env.BLACKBLAZE_BUCKET_NAME || "Backblaze B2"

  return (
    <div className="flex flex-1 flex-col">
      <Suspense fallback={null}>
        <RequireAuth>
          <AppHeader bucketName={bucketName} current="upload" />
          <UploadDashboard />
        </RequireAuth>
      </Suspense>
    </div>
  )
}
