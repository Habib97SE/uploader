import { expect, test } from "@playwright/test"

test("toggles the gallery between list and grid views", async ({ page }) => {
  await page.goto("/files")
  const main = page.getByRole("main")

  await expect(main.getByRole("button", { name: "List view" })).toHaveAttribute(
    "aria-pressed",
    "true"
  )
  await expect(main.getByRole("link", { name: /holiday\.jpg/ })).toBeVisible()
  await expect(
    main.getByText("2024-06-15/1-holiday.jpg", { exact: true })
  ).toBeVisible()

  await main.getByRole("button", { name: "Grid view" }).click()
  await expect(page).toHaveURL(/[?&]view=grid/)
  await expect(main.getByRole("button", { name: "Grid view" })).toHaveAttribute(
    "aria-pressed",
    "true"
  )
  await expect(main.getByRole("link", { name: /holiday\.jpg/ })).toBeVisible()
  await expect(
    main.getByText("2024-06-15/1-holiday.jpg", { exact: true })
  ).toHaveCount(0)

  await main.getByLabel("Name").fill("holiday")
  await expect(main.getByLabel("Name")).toHaveValue("holiday")
  await expect(page).toHaveURL(/[?&]q=holiday/)
  await expect(page).toHaveURL(/[?&]view=grid/)
  await expect(main.getByRole("link", { name: /holiday\.jpg/ })).toBeVisible()
  await expect(main.getByRole("link", { name: /today\.jpg/ })).toHaveCount(0)

  await main.getByRole("button", { name: "List view" }).click()
  await expect(page).toHaveURL(/[?&]q=holiday/)
  await expect(page).not.toHaveURL(/[?&]view=grid/)
  await expect(
    main.getByText("2024-06-15/1-holiday.jpg", { exact: true })
  ).toBeVisible()
})
