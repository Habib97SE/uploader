import { expect, test } from "@playwright/test"

test("shows an error when Backblaze listing fails", async ({ page }) => {
  await page.goto("/files")

  await expect(page.getByText("Could not load files").first()).toBeVisible()
  await expect(
    page.getByText("Photos and videos already saved from this iPhone.")
  ).toBeVisible()
})
