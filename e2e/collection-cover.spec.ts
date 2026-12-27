import { expect, test } from "@playwright/test"

import { CLIP_NAME, HOLIDAY_NAME } from "./helpers"

test("lets the owner choose a collection cover", async ({ page }) => {
  const collectionName = `Cover ${test.info().project.name} ${Date.now()}`

  await page.goto("/files")
  const main = page.getByRole("main")

  await main.getByRole("button", { name: `Actions for ${HOLIDAY_NAME}` }).click()
  await page.getByRole("menuitem", { name: "Add to collection" }).click()
  await page.getByLabel("New collection name").fill(collectionName)
  await page.getByRole("button", { name: "Create and add" }).click()
  await expect(
    page.getByRole("heading", { name: "Add to collection" })
  ).toHaveCount(0)

  await main.getByRole("button", { name: `Actions for ${CLIP_NAME}` }).click()
  await page.getByRole("menuitem", { name: "Add to collection" }).click()
  await page.getByRole("button", { name: collectionName }).click()
  await expect(
    page.getByRole("heading", { name: "Add to collection" })
  ).toHaveCount(0)

  const folder = main.getByRole("link", { name: new RegExp(collectionName) })
  await folder.click()
  await expect(page).toHaveURL(/\/files\/collections\//)

  await page.getByRole("button", { name: `Manage ${collectionName}` }).click()
  await page.getByRole("menuitem", { name: "Choose cover" }).click()
  await expect(page.getByRole("heading", { name: "Choose cover" })).toBeVisible()
  await page.getByRole("button", { name: `Use ${HOLIDAY_NAME} as cover` }).click()
  await expect(page.getByRole("heading", { name: "Choose cover" })).toHaveCount(0)

  await page.getByRole("button", { name: "All files" }).click()
  await expect(page).toHaveURL(/\/files$/)
  const cover = page
    .getByRole("main")
    .getByRole("link", { name: new RegExp(collectionName) })
  await cover.scrollIntoViewIfNeeded()
  await expect(cover.locator("img")).toHaveAttribute(
    "src",
    /fileName=2024-06-15%2F1-holiday\.jpg/
  )
})
