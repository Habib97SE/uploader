import { expect, test } from "@playwright/test"

import { HOLIDAY_NAME } from "./helpers"

test("shares a collection with one link", async ({ page }) => {
  const collectionName = `Share ${test.info().project.name} ${Date.now()}`

  await page.goto("/files")
  const main = page.getByRole("main")
  await main.getByRole("button", { name: `Actions for ${HOLIDAY_NAME}` }).click()
  await page.getByRole("menuitem", { name: "Add to collection" }).click()
  await page.getByLabel("New collection name").fill(collectionName)
  await page.getByRole("button", { name: "Create and add" }).click()
  await expect(
    page.getByRole("heading", { name: "Add to collection" })
  ).toHaveCount(0)

  await main.getByRole("link", { name: new RegExp(collectionName) }).click()
  await expect(page).toHaveURL(/\/files\/collections\//)

  await page.getByRole("button", { name: `Manage ${collectionName}` }).click()
  await page.getByRole("menuitem", { name: "Share collection" }).click()
  await expect(page.getByRole("heading", { name: "Share link" })).toBeVisible()
  await page.getByRole("button", { name: "Create link" }).click()

  const shareUrl = await page.getByLabel("Shareable link").inputValue()
  expect(shareUrl).toMatch(/\/s\/[A-Za-z0-9_-]{43}$/)

  await page.goto(shareUrl)
  await expect(page.getByRole("heading", { name: collectionName })).toBeVisible()
  await expect(
    page.getByRole("link", { name: `Open ${HOLIDAY_NAME}` })
  ).toBeVisible()
  await page.getByRole("link", { name: `Open ${HOLIDAY_NAME}` }).click()
  await expect(page.getByRole("dialog").getByRole("img", { name: HOLIDAY_NAME })).toBeVisible()
})
