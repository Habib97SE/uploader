import { expect, test, type Page } from "@playwright/test"

import { jpegFile, textFile } from "./helpers"

const UPLOAD_URL = "https://s3.example.backblazeb2.com/upload"

async function hydratedFileInput(page: Page) {
  const input = page.getByRole("main").locator('input[type="file"]')
  await expect(input).toBeAttached()
  await expect
    .poll(() =>
      input.evaluate((element) =>
        Object.keys(element).some(
          (key) =>
            key.startsWith("__reactFiber") || key.startsWith("__reactProps")
        )
      )
    )
    .toBe(true)
  return input
}

async function mockSuccessfulUpload(page: Page) {
  await page.route("**/api/upload/authorize", async (route) => {
    const body = route.request().postDataJSON() as { fileName?: string }
    await route.fulfill({
      json: {
        mode: "simple",
        objectKey: `2026-12-25/1-${body.fileName || "holiday.jpg"}`,
        contentType: "image/jpeg",
        takenAt: Date.now(),
        uploadUrl: UPLOAD_URL,
        authorizationToken: "upload-token",
        encodedFileName: body.fileName || "holiday.jpg",
      },
    })
  })

  await page.route(UPLOAD_URL, async (route) => {
    await route.fulfill({
      json: { fileId: "uploaded-1" },
    })
  })

  await page.route("**/api/upload/complete", async (route) => {
    await route.fulfill({
      json: { file: { fileName: "2026-12-25/1-holiday.jpg" } },
    })
  })
}

test("uploads a photo through the dropzone", async ({ page }) => {
  await mockSuccessfulUpload(page)
  await page.goto("/")

  await (await hydratedFileInput(page)).setInputFiles(jpegFile())

  await expect(page.getByText("holiday.jpg")).toBeVisible()
  await expect(page.getByText("Saved")).toBeVisible()
  await expect(page.getByText("1 saved, 0 in progress, 0 failed")).toBeVisible()
})

test("rejects a file that is not a photo or video", async ({ page }) => {
  await page.goto("/")
  await (await hydratedFileInput(page)).setInputFiles(textFile())

  await expect(page.getByRole("main").getByRole("status")).toHaveText(
    "notes.txt is not a photo or video."
  )
  await expect(
    page.getByText("Nothing backed up yet. Choose photos or videos to start.")
  ).toBeVisible()
})

test("retries a failed upload", async ({ page }) => {
  let authorizeCalls = 0

  await page.route("**/api/upload/authorize", async (route) => {
    authorizeCalls += 1
    if (authorizeCalls === 1) {
      await route.fulfill({
        status: 500,
        json: { error: "Upload failed" },
      })
      return
    }

    await route.fulfill({
      json: {
        mode: "simple",
        objectKey: "2026-12-25/1-holiday.jpg",
        contentType: "image/jpeg",
        takenAt: Date.now(),
        uploadUrl: UPLOAD_URL,
        authorizationToken: "upload-token",
        encodedFileName: "holiday.jpg",
      },
    })
  })
  await page.route(UPLOAD_URL, async (route) => {
    await route.fulfill({ json: { fileId: "uploaded-1" } })
  })
  await page.route("**/api/upload/complete", async (route) => {
    await route.fulfill({
      json: { file: { fileName: "2026-12-25/1-holiday.jpg" } },
    })
  })

  await page.goto("/")
  await (await hydratedFileInput(page)).setInputFiles(jpegFile())

  await expect(page.getByText("Failed")).toBeVisible()
  await expect(page.getByText("Upload failed")).toBeVisible()

  await page.getByRole("button", { name: "Retry" }).click()
  await expect(page.getByText("Saved")).toBeVisible()
})

test("resumes an interrupted video after a reload without uploading its saved part again", async ({ page }) => {
  test.skip(test.info().project.name !== "Desktop Chrome", "Large-file reload coverage runs once; mobile upload and trash flows run separately")
  const partSize = 10 * 1024 * 1024
  const parts = new Map<number, { partNumber: number; contentLength: number; contentSha1: string }>()
  const counts = new Map<number, number>()
  let starts = 0
  let offline = true
  const target = { mode: "large", sessionId: "browser-resume", partSize }
  await page.route("**/api/upload/resume", async route => {
    const body = route.request().postDataJSON()
    if (body.action === "start") {
      starts++
      return route.fulfill({ json: { ...target, parts: [] } })
    }
    if (body.action === "resume") return route.fulfill({ json: { ...target, parts: [...parts.values()] } })
    if (body.action === "part") return route.fulfill({ json: { uploadUrl: UPLOAD_URL, authorizationToken: "part-token" } })
    if (body.action === "complete") return route.fulfill({ json: { file: { fileName: "2027-01-01/1-resume.mp4" } } })
    return route.fulfill({ status: 400, json: { error: "Unexpected action" } })
  })
  await page.route(UPLOAD_URL, async route => {
    const headers = route.request().headers()
    const number = Number(headers["x-bz-part-number"])
    if (offline && number === 2) return route.fulfill({ status: 503, json: { message: "Connection interrupted" } })
    counts.set(number, (counts.get(number) ?? 0) + 1)
    parts.set(number, { partNumber: number, contentLength: partSize, contentSha1: headers["x-bz-content-sha1"] })
    return route.fulfill({ json: { ok: true } })
  })
  async function selectVideo() {
    await hydratedFileInput(page)
    await page.evaluate(() => {
      const transfer = new DataTransfer()
      transfer.items.add(new File([new Uint8Array(100 * 1024 * 1024)], "resume.mp4", { type: "video/mp4", lastModified: 12345 }))
      const input = document.querySelector<HTMLInputElement>('input[type="file"]')!
      input.files = transfer.files
      input.dispatchEvent(new Event("change", { bubbles: true }))
    })
  }
  await page.goto("/")
  await selectVideo()
  await expect(page.getByRole("button", { name: "Retry", exact: true })).toBeVisible()
  expect(parts.size).toBe(1)
  await page.reload()
  await expect(page.getByRole("heading", { name: "Continue a backup" })).toBeVisible()
  offline = false
  await selectVideo()
  await expect(page.getByText("Saved", { exact: true })).toBeVisible()
  expect(starts).toBe(1)
  expect(counts.get(1)).toBe(1)
  expect(parts.size).toBe(10)
  await expect(page.getByRole("heading", { name: "Continue a backup" })).toHaveCount(0)
})
