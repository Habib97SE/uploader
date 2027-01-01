import { expect, test } from "@playwright/test"

function deleteTarget(projectName: string) {
  const slug = projectName.toLowerCase().replace(/[^a-z0-9]+/g, "-")
  return {
    fileName: `2024-06-17/1-delete-${slug}.jpg`,
    displayName: `delete-${slug}.jpg`,
  }
}

test("selects gallery files, clears them, and restores a trashed original", async ({
  page,
}) => {
  const target = deleteTarget(test.info().project.name)
  await page.goto("/files")
  const main = page.getByRole("main")

  await main.getByRole("link", { name: /holiday\.jpg/ }).hover()
  await expect(
    main.getByRole("checkbox", { name: "Select holiday.jpg" })
  ).toBeVisible()
  await main.getByRole("checkbox", { name: "Select holiday.jpg" }).check()
  await main
    .getByRole("link", { name: new RegExp(target.displayName) })
    .hover()
  await main
    .getByRole("checkbox", { name: `Select ${target.displayName}` })
    .check()

  await expect(page.getByText("2 selected")).toBeVisible()
  await page.getByRole("button", { name: "Clear selection" }).click()
  await expect(page.getByText("2 selected")).toHaveCount(0)
  await expect(
    main.getByRole("checkbox", { name: "Select holiday.jpg" })
  ).not.toBeChecked()

  await main
    .getByRole("link", { name: new RegExp(target.displayName) })
    .hover()
  await main
    .getByRole("checkbox", { name: `Select ${target.displayName}` })
    .check()
  await expect(page.getByText("1 selected")).toBeVisible()
  await page.getByRole("button", { name: "Delete", exact: true }).click()
  await expect(
    page.getByRole("heading", { name: "Delete this file?" })
  ).toBeVisible()
  await page
    .getByRole("alertdialog")
    .getByRole("button", { name: "Delete", exact: true })
    .click()

  await expect(
    main.getByRole("checkbox", { name: `Select ${target.displayName}` })
  ).toHaveCount(0)
  await expect(
    main.getByRole("link", { name: new RegExp(target.displayName) })
  ).toHaveCount(0)
  await expect(main.getByRole("link", { name: /holiday\.jpg/ })).toBeVisible()
  await main.getByRole("link", { name: "Open trash" }).click()
  await expect(page.getByRole("heading", { name: "Trash", exact: true })).toBeVisible()
  await page.getByRole("button", { name: `Restore ${target.displayName}`, exact: true }).click()
  await expect(page.getByRole("button", { name: `Restore ${target.displayName}`, exact: true })).toHaveCount(0)
  await page.getByRole("link", { name: "Back to files" }).click()
  await expect(page.getByRole("main").getByRole("link", { name: new RegExp(target.displayName) })).toBeVisible()
})
