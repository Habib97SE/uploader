import { requireApiSession } from "@/features/auth/server/dal"
import { uploadToB2 } from "@/features/upload/server/b2"
import { resolveTakenAt } from "@/features/upload/server/taken-at"

export async function handleUpload(request: Request) {
  const unauthorized = await requireApiSession()
  if (unauthorized) return unauthorized

  try {
    const encodedName = request.headers.get("x-file-name")
    if (!encodedName) {
      return Response.json({ error: "Missing file name" }, { status: 400 })
    }

    let fileName = encodedName
    try {
      fileName = decodeURIComponent(encodedName)
    } catch {
      fileName = encodedName
    }

    const body = Buffer.from(await request.arrayBuffer())
    if (body.byteLength === 0) {
      return Response.json({ error: "Missing file body" }, { status: 400 })
    }

    const contentType =
      request.headers.get("x-file-type") ||
      request.headers.get("content-type") ||
      "b2/x-auto"

    const takenAt = await resolveTakenAt(
      body,
      request.headers.get("x-file-last-modified")
    )

    const uploaded = await uploadToB2({
      fileName,
      contentType:
        contentType === "application/octet-stream" ? "b2/x-auto" : contentType,
      body,
      takenAt,
    })

    return Response.json({ file: uploaded })
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Upload failed unexpectedly"
    return Response.json({ error: message }, { status: 500 })
  }
}
