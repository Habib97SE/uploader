import { expect, test } from "@playwright/test"

test.describe.configure({ mode: "serial" })

test("adds a file to a new collection and manages it", async ({ page }) => {
  const collectionName = `Trip ${test.info().project.name} ${Date.now()}`

  await page.goto("/files")
  const main = page.getByRole("main")
  await expect(
    main.getByRole("button", { name: "Actions for holiday.jpg" })
  ).toBeVisible()
  await expect(main.getByText("Collections", { exact: true })).toBeVisible()

  await main.getByRole("button", { name: "Actions for holiday.jpg" }).click()
  await page.getByRole("menuitem", { name: "Add to collection" }).click()
  await expect(
    page.getByRole("heading", { name: "Add to collection" })
  ).toBeVisible()

  await page.getByLabel("New collection name").fill(collectionName)
  await page.getByRole("button", { name: "Create and add" }).click()
  await expect(
    page.getByRole("heading", { name: "Add to collection" })
  ).toHaveCount(0)

  const folder = main.getByRole("link", { name: new RegExp(collectionName) })
  await expect(folder).toBeVisible()
  await folder.click()
  await expect(page).toHaveURL(/\/files\/collections\//)
  await expect(
    page.getByRole("main").getByRole("link", { name: /holiday\.jpg/ })
  ).toBeVisible()

  await page
    .getByRole("button", { name: "Actions for holiday.jpg" })
    .click()
  await page.getByRole("menuitem", { name: "Remove from collection" }).click()
  await expect(
    page.getByText("This collection is empty. Add photos or videos from the Files page.")
  ).toBeVisible()

  await page.getByRole("button", { name: `Manage ${collectionName}` }).click()
  await page.getByRole("menuitem", { name: "Rename" }).click()
  const renamed = `${collectionName} renamed`
  await page.getByLabel("Collection name").fill(renamed)
  await page.getByRole("button", { name: "Save" }).click()
  await expect(page.getByText(renamed)).toBeVisible()

  await page.getByRole("button", { name: `Manage ${renamed}` }).click()
  await page.getByRole("menuitem", { name: "Delete collection" }).click()
  await page.getByRole("button", { name: "Delete collection" }).click()
  await expect(page).toHaveURL(/\/files$/)
  await expect(
    page.getByRole("main").getByRole("link", { name: new RegExp(renamed) })
  ).toHaveCount(0)
})
