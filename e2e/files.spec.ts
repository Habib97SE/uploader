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
    today.monthDay === "06-15" || today.monthDay === "06-16" ? 2 : 1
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
