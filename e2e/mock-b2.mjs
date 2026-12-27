import { createServer } from "node:http"

const PORT = Number(process.env.E2E_B2_PORT || 3199)
const FAIL_AUTH = process.env.E2E_B2_FAIL_AUTH === "1"
const BUCKET_ID = "e2e-bucket-id"
const BUCKET_NAME = "e2e-gallery"
const JPEG = Buffer.from(
  "/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA=",
  "base64"
)
const CLIP = Buffer.from("clip-bytes-for-range-preview")

function todayFile() {
  const now = new Date()
  const year = now.getFullYear()
  const month = String(now.getMonth() + 1).padStart(2, "0")
  const day = String(now.getDate()).padStart(2, "0")
  return {
    fileId: "today-1",
    fileName: `${year}-${month}-${day}/1-today.jpg`,
    contentType: "image/jpeg",
    contentLength: JPEG.length,
    uploadTimestamp: Date.now(),
    action: "upload",
    fileInfo: {
      "taken-at": String(
        new Date(year, now.getMonth(), now.getDate(), 9, 0, 0).getTime()
      ),
    },
  }
}

function deleteTarget(slug) {
  return {
    fileId: `delete-${slug}`,
    fileName: `2024-06-17/1-delete-${slug}.jpg`,
    contentType: "image/jpeg",
    contentLength: JPEG.length,
    uploadTimestamp: Date.UTC(2024, 5, 17, 12, 0, 0),
    action: "upload",
    fileInfo: {
      "taken-at": String(new Date(2024, 5, 17, 9, 0, 0).getTime()),
    },
  }
}

const files = [
  todayFile(),
  {
    fileId: "holiday-1",
    fileName: "2024-06-15/1-holiday.jpg",
    contentType: "image/jpeg",
    contentLength: JPEG.length,
    uploadTimestamp: Date.UTC(2024, 5, 16, 12, 0, 0),
    action: "upload",
    fileInfo: {
      "taken-at": String(new Date(2024, 5, 15, 9, 30, 0).getTime()),
    },
  },
  {
    fileId: "clip-1",
    fileName: "2024-06-16/1-clip.mp4",
    contentType: "video/mp4",
    contentLength: CLIP.length,
    uploadTimestamp: Date.UTC(2024, 5, 16, 18, 0, 0),
    action: "upload",
    fileInfo: {
      "taken-at": String(new Date(2024, 5, 16, 17, 0, 0).getTime()),
    },
  },
  deleteTarget("desktop-chrome"),
  deleteTarget("mobile-chrome"),
  deleteTarget("mobile-safari"),
]

function json(response, status, body) {
  response.writeHead(status, { "Content-Type": "application/json" })
  response.end(JSON.stringify(body))
}

async function readJson(request) {
  const chunks = []
  for await (const chunk of request) chunks.push(chunk)
  const raw = Buffer.concat(chunks).toString("utf8")
  return raw ? JSON.parse(raw) : {}
}

const server = createServer(async (request, response) => {
  const url = new URL(request.url || "/", `http://127.0.0.1:${PORT}`)

  if (url.pathname === "/health") {
    json(response, 200, { ok: true })
    return
  }

  if (url.pathname === "/b2api/v3/b2_authorize_account") {
    if (FAIL_AUTH) {
      json(response, 401, {
        status: 401,
        code: "unauthorized",
        message: "Could not authorize with Backblaze B2",
      })
      return
    }

    json(response, 200, {
      authorizationToken: "e2e-token",
      apiInfo: {
        storageApi: {
          apiUrl: `http://127.0.0.1:${PORT}`,
          downloadUrl: `http://127.0.0.1:${PORT}`,
          bucketId: BUCKET_ID,
          bucketName: BUCKET_NAME,
        },
      },
    })
    return
  }

  if (url.pathname === "/b2api/v3/b2_list_file_names") {
    json(response, 200, { files, nextFileName: null })
    return
  }

  if (url.pathname === "/b2api/v3/b2_delete_file_version") {
    const body = await readJson(request)
    const index = files.findIndex(
      (file) => file.fileId === body.fileId && file.fileName === body.fileName
    )
    if (index === -1) {
      json(response, 400, { message: "File not present" })
      return
    }
    const [removed] = files.splice(index, 1)
    json(response, 200, { fileId: removed.fileId, fileName: removed.fileName })
    return
  }

  if (url.pathname.startsWith(`/file/${BUCKET_NAME}/`)) {
    const fileName = decodeURIComponent(
      url.pathname.slice(`/file/${BUCKET_NAME}/`.length)
    )
    const file = files.find((item) => item.fileName === fileName)
    if (!file) {
      json(response, 404, { message: "File not present" })
      return
    }

    const body = file.contentType.startsWith("video/") ? CLIP : JPEG
    const range = request.headers.range
    const match = typeof range === "string" ? /^bytes=(\d+)-(\d*)$/.exec(range) : null
    const suffix = typeof range === "string" ? /^bytes=-(\d+)$/.exec(range) : null

    if (match || suffix) {
      let start = 0
      let end = body.length - 1
      if (match) {
        start = Number(match[1])
        end = match[2] ? Number(match[2]) : body.length - 1
      } else if (suffix) {
        start = Math.max(body.length - Number(suffix[1]), 0)
      }

      if (start >= body.length || start > end) {
        response.writeHead(416, {
          "Content-Range": `bytes */${body.length}`,
          "Accept-Ranges": "bytes",
        })
        response.end()
        return
      }

      end = Math.min(end, body.length - 1)
      const slice = body.subarray(start, end + 1)
      response.writeHead(206, {
        "Content-Type": file.contentType,
        "Content-Length": slice.length,
        "Content-Range": `bytes ${start}-${end}/${body.length}`,
        "Accept-Ranges": "bytes",
      })
      response.end(slice)
      return
    }

    response.writeHead(200, {
      "Content-Type": file.contentType,
      "Content-Length": body.length,
      "Accept-Ranges": "bytes",
    })
    response.end(body)
    return
  }

  json(response, 404, { message: "Not found" })
})

server.listen(PORT, "127.0.0.1")
