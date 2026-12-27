import { expect, test } from "@playwright/test"

test("filters the gallery by name, type, and year", async ({ page }) => {
  await page.goto("/files")
  const main = page.getByRole("main")

  await expect(main.getByRole("link", { name: /holiday\.jpg/ })).toBeVisible()
  await expect(main.getByRole("link", { name: /today\.jpg/ })).toBeVisible()
  await expect(main.getByRole("link", { name: /clip\.mp4/ })).toBeVisible()

  await main.getByLabel("Name").fill("holiday")
  await expect(main.getByLabel("Name")).toHaveValue("holiday")
  await expect(page).toHaveURL(/[?&]q=holiday/)
  await expect(main.getByRole("link", { name: /holiday\.jpg/ })).toBeVisible()
  await expect(main.getByRole("link", { name: /today\.jpg/ })).toHaveCount(0)
  await expect(main.getByRole("link", { name: /clip\.mp4/ })).toHaveCount(0)

  await main.getByRole("button", { name: "Clear filters" }).click()
  await expect(page).toHaveURL(/\/files$/)
  await expect(main.getByRole("link", { name: /today\.jpg/ })).toBeVisible()

  await main.getByRole("button", { name: "Videos" }).click()
  await expect(page).toHaveURL(/[?&]type=video/)
  await expect(main.getByRole("link", { name: /clip\.mp4/ })).toBeVisible()
  await expect(main.getByRole("link", { name: /holiday\.jpg/ })).toHaveCount(0)
  await expect(main.getByRole("link", { name: /today\.jpg/ })).toHaveCount(0)

  await main.getByRole("button", { name: "Clear filters" }).click()
  await expect(page).toHaveURL(/\/files$/)
  await main.getByLabel("Year").selectOption("2024")
  await expect(page).toHaveURL(/\/files\?year=2024$/)
  await expect(main.getByRole("link", { name: /holiday\.jpg/ })).toBeVisible()
  await expect(main.getByRole("link", { name: /clip\.mp4/ })).toBeVisible()
  await expect(main.getByRole("link", { name: /today\.jpg/ })).toHaveCount(
    new Date().getFullYear() === 2024 ? 1 : 0
  )
})

test("shows an empty state when filters match nothing", async ({ page }) => {
  await page.goto("/files?q=missing-file")
  const main = page.getByRole("main")

  await expect(
    main.getByText("No photos or videos match these filters.")
  ).toBeVisible()
  await expect(main.getByRole("link", { name: /holiday\.jpg/ })).toHaveCount(0)
})
