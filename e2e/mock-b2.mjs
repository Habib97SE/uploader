import { createServer } from "node:http"

const PORT = Number(process.env.E2E_B2_PORT || 3199)
const BUCKET_ID = "e2e-bucket-id"
const BUCKET_NAME = "e2e-gallery"
const JPEG = Buffer.from(
  "/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA=",
  "base64"
)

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

const FILES = [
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
    contentLength: JPEG.length,
    uploadTimestamp: Date.UTC(2024, 5, 16, 18, 0, 0),
    action: "upload",
    fileInfo: {
      "taken-at": String(new Date(2024, 5, 16, 17, 0, 0).getTime()),
    },
  },
]

function json(response, status, body) {
  response.writeHead(status, { "Content-Type": "application/json" })
  response.end(JSON.stringify(body))
}

const server = createServer(async (request, response) => {
  const url = new URL(request.url || "/", `http://127.0.0.1:${PORT}`)

  if (url.pathname === "/health") {
    json(response, 200, { ok: true })
    return
  }

  if (url.pathname === "/b2api/v3/b2_authorize_account") {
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
    json(response, 200, { files: FILES, nextFileName: null })
    return
  }

  if (url.pathname.startsWith(`/file/${BUCKET_NAME}/`)) {
    response.writeHead(200, {
      "Content-Type": "image/jpeg",
      "Content-Length": JPEG.length,
    })
    response.end(JPEG)
    return
  }

  json(response, 404, { message: "Not found" })
})

server.listen(PORT, "127.0.0.1")
