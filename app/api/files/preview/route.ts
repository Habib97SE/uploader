import { requireApiSession } from "@/features/auth/server/dal"
import {
  downloadB2File,
  isSafeObjectKey,
} from "@/features/upload/server"

export async function GET(request: Request) {
  const unauthorized = await requireApiSession()
  if (unauthorized) return unauthorized

  const fileName = new URL(request.url).searchParams.get("fileName")

  if (!fileName || !isSafeObjectKey(fileName)) {
    return Response.json({ error: "Missing file name" }, { status: 400 })
  }

  try {
    const response = await downloadB2File(fileName)

    if (!response.ok || !response.body) {
      return Response.json(
        { error: "Could not open that file" },
        { status: response.status === 404 ? 404 : 502 }
      )
    }

    return new Response(response.body, {
      headers: {
        "Content-Type":
          response.headers.get("content-type") || "application/octet-stream",
        "Cache-Control": "private, max-age=60",
        "Content-Disposition": "inline",
      },
    })
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Could not open that file"
    return Response.json({ error: message }, { status: 500 })
  }
}
