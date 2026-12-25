import { expect, test } from "@playwright/test"

test("opens the upload app without signing in", async ({ page }) => {
  await page.goto("/")

  await expect(page).toHaveURL(/\/$/)
  await expect(
    page.getByRole("heading", { name: "Gallery backup" })
  ).toBeVisible()
  await expect(
    page.getByText(
      "Back up photos and videos from this iPhone to your private storage."
    )
  ).toBeVisible()
})

test("moves between upload, files, and security", async ({ page }) => {
  await page.goto("/")

  await page.getByRole("link", { name: "Files" }).click()
  await expect(page).toHaveURL(/\/files$/)
  await expect(
    page.getByRole("link", { name: "Files" })
  ).toHaveAttribute("aria-current", "page")
  await expect(
    page.getByText("Photos and videos already saved from this iPhone.")
  ).toBeVisible()

  await page.getByRole("link", { name: "Security" }).click()
  await expect(page).toHaveURL(/\/security$/)
  await expect(page.getByRole("heading", { name: "Security" })).toBeVisible()

  await page.getByRole("button", { name: "Back" }).click()
  await expect(page).toHaveURL(/\/$/)
  await expect(
    page.getByRole("link", { name: "Upload" })
  ).toHaveAttribute("aria-current", "page")
})

test("returns to upload from the mobile files shortcut", async ({
  page,
  isMobile,
}) => {
  test.skip(!isMobile, "The shortcut is only shown on small screens")

  await page.goto("/files")
  await page.getByRole("button", { name: "Back up more" }).click()
  await expect(page).toHaveURL(/\/$/)
  await expect(
    page.getByText(
      "Back up photos and videos from this iPhone to your private storage."
    )
  ).toBeVisible()
})
