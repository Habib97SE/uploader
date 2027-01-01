import { timingSafeEqual } from "node:crypto"

import { purgeExpiredTrash } from "@/features/trash/server/trash"
import { expireUploadSessions } from "@/features/upload/server/resumable"

export const maxDuration = 60

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET
  if (!secret || secret.length < 32) {
    return Response.json({ error: "Maintenance is not configured" }, { status: 503 })
  }
  const expected = Buffer.from(`Bearer ${secret}`)
  const supplied = Buffer.from(request.headers.get("authorization") || "")
  if (expected.length !== supplied.length || !timingSafeEqual(expected, supplied)) {
    return Response.json({ error: "Unauthorized" }, { status: 401 })
  }
  try {
    const trash = await purgeExpiredTrash()
    const uploads = await expireUploadSessions()
    return Response.json({ trash, uploads }, {
      status: trash.failed || uploads.failed ? 503 : 200,
      headers: { "Cache-Control": "no-store" },
    })
  } catch {
    return Response.json({ error: "Maintenance failed; retry required" }, { status: 503 })
  }
}
