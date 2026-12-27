import { expect, test } from "@playwright/test"

import { HOLIDAY_FILE, todayFileName, todayStamp } from "./helpers"

test("lists mocked files and on-this-day memories", async ({ page }) => {
  const today = todayStamp()
  await page.goto("/files")
  const main = page.getByRole("main")

  await expect(main.getByText("Backed up files")).toBeVisible()
  await expect(main.getByRole("link", { name: /holiday\.jpg/ })).toBeVisible()
  await expect(main.getByRole("link", { name: /today\.jpg/ })).toBeVisible()
  await expect(main.getByText("On this day")).toBeVisible()
  const onThisDayCount =
    today.monthDay === "06-17"
      ? 4
      : today.monthDay === "06-15" || today.monthDay === "06-16"
        ? 2
        : 1
  await expect(
    main.getByText(
      `${onThisDayCount} ${onThisDayCount === 1 ? "photo or video" : "photos and videos"} from ${new Intl.DateTimeFormat(
        "en",
        {
          month: "long",
          day: "numeric",
        }
      ).format(new Date(2024, Number(today.month) - 1, Number(today.day)))}.`
    )
  ).toBeVisible()
})

test("opens the day page from on this day", async ({ page }) => {
  const today = todayStamp()
  const dayLabel = new Intl.DateTimeFormat("en", {
    month: "long",
    day: "numeric",
  }).format(new Date(2024, Number(today.month) - 1, Number(today.day)))

  await page.goto("/files")
  await page.getByRole("link", { name: /On this day/ }).click()

  await expect(page).toHaveURL(new RegExp(`/files/day/${today.monthDay}$`))
  const main = page.getByRole("main")
  await expect(main.getByText(dayLabel, { exact: true })).toBeVisible()
  await expect(main.getByRole("link", { name: /today\.jpg/ })).toBeVisible()
  await expect(main.getByRole("link", { name: /holiday\.jpg/ })).toHaveCount(0)

  await page.getByRole("button", { name: "All files" }).click()
  await expect(page).toHaveURL(/\/files$/)
})

test("previews a stored photo", async ({ page }) => {
  await page.goto("/files")

  const preview = await page.request.get(
    `/api/files/preview?fileName=${encodeURIComponent(HOLIDAY_FILE)}`
  )
  expect(preview.status()).toBe(200)
  expect(preview.headers()["content-type"]).toContain("image/jpeg")

  const todayPreview = await page.request.get(
    `/api/files/preview?fileName=${encodeURIComponent(todayFileName())}`
  )
  expect(todayPreview.status()).toBe(200)
})

test("serves a cached gallery thumbnail", async ({ page }) => {
  await page.goto("/files")
  const main = page.getByRole("main")

  const holiday = main.getByRole("link", { name: /holiday\.jpg/ })
  await holiday.scrollIntoViewIfNeeded()
  await expect(holiday.locator("img")).toHaveAttribute(
    "src",
    `/api/files/thumb?fileName=${encodeURIComponent(HOLIDAY_FILE)}`
  )

  const thumb = await page.request.get(
    `/api/files/thumb?fileName=${encodeURIComponent(HOLIDAY_FILE)}`
  )
  expect(thumb.status()).toBe(200)
  expect(thumb.headers()["content-type"]).toContain("image/jpeg")
  expect(thumb.headers()["cache-control"]).toContain("max-age=86400")

  const videoThumb = await page.request.get(
    `/api/files/thumb?fileName=${encodeURIComponent("2024-06-16/1-clip.mp4")}`
  )
  expect(videoThumb.status()).toBe(415)
})

test("serves a byte range for video preview", async ({ page }) => {
  await page.goto("/files")

  const preview = await page.request.get(
    `/api/files/preview?fileName=${encodeURIComponent("2024-06-16/1-clip.mp4")}`,
    { headers: { Range: "bytes=0-3" } }
  )

  expect(preview.status()).toBe(206)
  expect(preview.headers()["content-type"]).toContain("video/mp4")
  expect(preview.headers()["accept-ranges"]).toBe("bytes")
  expect(preview.headers()["content-range"]).toMatch(/^bytes 0-3\/\d+$/)
  expect(await preview.body()).toEqual(Buffer.from("clip"))

  const openRange = await page.request.get(
    `/api/files/preview?fileName=${encodeURIComponent("2024-06-16/1-clip.mp4")}`,
    { headers: { Range: "bytes=0-" } }
  )
  expect(openRange.status()).toBe(206)
  expect(openRange.headers()["content-range"]).toMatch(/^bytes 0-\d+\/\d+$/)
  expect(await openRange.body()).toEqual(Buffer.from("clip-bytes-for-range-preview"))

  const head = await page.request.fetch(
    `/api/files/preview?fileName=${encodeURIComponent("2024-06-16/1-clip.mp4")}`,
    { method: "HEAD", timeout: 5000 }
  )
  expect(head.status()).toBe(200)
  expect(head.headers()["accept-ranges"]).toBe("bytes")
})

test("downloads the original file from the file menu", async ({ page }) => {
  await page.goto("/files")
  const main = page.getByRole("main")

  const downloadRequest = await page.request.get(
    `/api/files/download?fileName=${encodeURIComponent(HOLIDAY_FILE)}`
  )
  expect(downloadRequest.status()).toBe(200)
  expect(downloadRequest.headers()["content-type"]).toContain("image/jpeg")
  expect(downloadRequest.headers()["content-disposition"]).toContain(
    'attachment; filename="holiday.jpg"'
  )

  await main.getByRole("button", { name: "Actions for holiday.jpg" }).click()
  const downloadItem = page.getByRole("menuitem", { name: "Download original" })
  await expect(downloadItem).toHaveAttribute(
    "href",
    `/api/files/download?fileName=${encodeURIComponent(HOLIDAY_FILE)}`
  )

  const downloadPromise = page.waitForEvent("download")
  await downloadItem.click()
  const download = await downloadPromise
  expect(download.suggestedFilename()).toBe("holiday.jpg")
})
