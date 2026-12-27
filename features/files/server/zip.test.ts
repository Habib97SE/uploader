/** @vitest-environment node */
import { mkdtemp, rm, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import path from "node:path"
import { execFile } from "node:child_process"
import { promisify } from "node:util"
import { afterEach, describe, expect, test } from "vitest"

import { zipDownloadStream } from "@/features/files/server/zip"

const execFileAsync = promisify(execFile)

let tempDir = ""

afterEach(async () => {
  if (tempDir) await rm(tempDir, { recursive: true, force: true })
  tempDir = ""
})

describe("zipStoredFiles", () => {
  test("writes a readable store zip with unique entry names", async () => {
    tempDir = await mkdtemp(path.join(tmpdir(), "uploader-zip-"))
    const archive = path.join(tempDir, "gallery-backup.zip")
    const stream = zipDownloadStream([
      {
        name: "2024-06-15/1-holiday.jpg",
        open: async () => new Response("photo-bytes"),
      },
      {
        name: "2024-06-16/2-holiday.jpg",
        open: async () => new Response("second-bytes"),
      },
    ])

    await writeFile(archive, Buffer.from(await new Response(stream).arrayBuffer()))

    const { stdout } = await execFileAsync("python3", [
      "-c",
      "import json,sys,zipfile; z=zipfile.ZipFile(sys.argv[1]); print(json.dumps({name: z.read(name).decode() for name in z.namelist()}))",
      archive,
    ])

    expect(JSON.parse(stdout)).toEqual({
      "holiday.jpg": "photo-bytes",
      "holiday (2).jpg": "second-bytes",
    })
  })
})
