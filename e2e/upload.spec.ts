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
