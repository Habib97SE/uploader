import { expect, test } from "@playwright/test"

test("opens the security page shell", async ({ page }) => {
  await page.goto("/security")

  await expect(page.getByRole("heading", { name: "Security" })).toBeVisible()
  await expect(page.getByText("Your devices")).toBeVisible()
  await expect(page.getByText("Recovery codes", { exact: true })).toBeVisible()
  await expect(
    page.getByRole("button", { name: "Add this device" })
  ).toBeVisible()
  await expect(page.getByRole("button", { name: "Back" })).toBeVisible()
})
