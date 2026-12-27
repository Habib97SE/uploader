import { expect, test } from "@playwright/test"

test("creates a share link and opens the shared file", async ({ page }) => {
  await page.goto("/files")
  const main = page.getByRole("main")
  await expect(
    main.getByRole("button", { name: "Actions for holiday.jpg" })
  ).toBeVisible()

  await main.getByRole("button", { name: "Actions for holiday.jpg" }).click()
  await page.getByRole("menuitem", { name: "Share link" }).click()
  await expect(page.getByRole("heading", { name: "Share link" })).toBeVisible()

  await page.getByRole("button", { name: "7 days" }).click()
  await page.getByRole("button", { name: "Create link" }).click()

  const linkField = page.getByLabel("Shareable link")
  await expect(linkField).toBeVisible()
  const shareUrl = await linkField.inputValue()
  expect(shareUrl).toMatch(/\/s\/[A-Za-z0-9_-]{43}$/)

  await page.goto(shareUrl)
  await expect(page.getByRole("heading", { name: "holiday.jpg" })).toBeVisible()
  await expect(page.getByRole("img", { name: "holiday.jpg" })).toBeVisible()

  await page.goto("/files")
  await main.getByRole("button", { name: "Actions for holiday.jpg" }).click()
  await page.getByRole("menuitem", { name: "Share link" }).click()
  await expect(
    page.getByText(/Opened (once|\d+ times)/).first()
  ).toBeVisible()
})

test("creates a PIN-protected share link and unlocks it", async ({ page }) => {
  await page.goto("/files")
  const main = page.getByRole("main")
  await main.getByRole("button", { name: "Actions for holiday.jpg" }).click()
  await page.getByRole("menuitem", { name: "Share link" }).click()
  await page.getByLabel("Require a PIN").check()
  await page.getByLabel("Share PIN").fill("2468")
  await page.getByRole("button", { name: "Create link" }).click()

  const shareUrl = await page.getByLabel("Shareable link").inputValue()
  await expect(page.getByLabel("PIN for this link")).toHaveValue("2468")

  await page.goto(shareUrl)
  await expect(
    page.getByRole("heading", { name: "This shared file is locked" })
  ).toBeVisible()
  await expect(page.getByRole("img", { name: "holiday.jpg" })).toHaveCount(0)

  await page.getByLabel("Share PIN").fill("2468")
  await expect(page.getByRole("button", { name: "Unlock" })).toBeEnabled()
  await page.getByRole("button", { name: "Unlock" }).click()
  await expect(page.getByRole("heading", { name: "holiday.jpg" })).toBeVisible()
  await expect(page.getByRole("img", { name: "holiday.jpg" })).toBeVisible()
})

test("lets the owner choose a custom expiry", async ({ page }) => {
  await page.goto("/files")
  await page
    .getByRole("main")
    .getByRole("button", { name: "Actions for holiday.jpg" })
    .click()
  await page.getByRole("menuitem", { name: "Share link" }).click()
  await page.getByRole("button", { name: "Custom" }).click()
  await expect(page.getByLabel("Custom expiry date and time")).toBeVisible()
})
