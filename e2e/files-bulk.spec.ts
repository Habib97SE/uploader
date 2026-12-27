import { expect, test } from "@playwright/test"

import { CLIP_NAME, HOLIDAY_NAME } from "./helpers"

test("adds selected files to a collection and downloads them", async ({
  page,
}) => {
  const collectionName = `Bulk ${test.info().project.name} ${Date.now()}`

  await page.goto("/files")
  const main = page.getByRole("main")

  await main.getByRole("link", { name: new RegExp(HOLIDAY_NAME) }).hover()
  await main.getByRole("checkbox", { name: `Select ${HOLIDAY_NAME}` }).check()
  await main.getByRole("link", { name: new RegExp(CLIP_NAME) }).hover()
  await main.getByRole("checkbox", { name: `Select ${CLIP_NAME}` }).check()
  await expect(page.getByText("2 selected")).toBeVisible()

  const downloadControl = page.getByRole("button", { name: "Download" })
  await expect(downloadControl).toHaveAttribute(
    "href",
    /fileName=2024-06-15%2F1-holiday\.jpg/
  )
  const downloadPromise = page.waitForEvent("download")
  await downloadControl.click()
  const download = await downloadPromise
  expect(download.suggestedFilename()).toBe("gallery-backup.zip")
  expect(await download.failure()).toBeNull()

  await page.getByRole("button", { name: "Collection" }).click()
  await expect(
    page.getByRole("heading", { name: "Add to collection" })
  ).toBeVisible()
  await page.getByLabel("New collection name").fill(collectionName)
  await page.getByRole("button", { name: "Create and add" }).click()
  await expect(
    page.getByRole("heading", { name: "Add to collection" })
  ).toHaveCount(0)
  await expect(page.getByText("2 selected")).toHaveCount(0)

  const folder = main.getByRole("link", { name: new RegExp(collectionName) })
  await expect(folder).toBeVisible()
  await folder.click()
  await expect(page).toHaveURL(/\/files\/collections\//)
  await expect(
    page.getByRole("main").getByRole("link", { name: new RegExp(HOLIDAY_NAME) })
  ).toBeVisible()
  await expect(
    page.getByRole("main").getByRole("link", { name: new RegExp(CLIP_NAME) })
  ).toBeVisible()
})
