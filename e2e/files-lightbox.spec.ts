import { expect, test } from "@playwright/test"

import { CLIP_NAME, HOLIDAY_NAME } from "./helpers"

test("opens a gallery file in a lightbox and moves through the list", async ({
  page,
}) => {
  await page.goto("/files")
  const main = page.getByRole("main")

  await main.getByRole("link", { name: `Open ${HOLIDAY_NAME}` }).click()
  await expect(page).toHaveURL(/\/files$/)

  const dialog = page.getByRole("dialog")
  await expect(dialog.getByRole("heading", { name: HOLIDAY_NAME })).toBeVisible()
  await expect(dialog.getByRole("img", { name: HOLIDAY_NAME })).toBeVisible()
  await expect(dialog.getByRole("button", { name: "Next file" })).toBeDisabled()

  await dialog.getByRole("button", { name: "Previous file" }).click()
  await expect(dialog.getByRole("heading", { name: HOLIDAY_NAME })).toHaveCount(
    0
  )

  const previousName = await dialog.getByRole("heading").innerText()
  await page.keyboard.press("ArrowRight")
  await expect(dialog.getByRole("heading", { name: HOLIDAY_NAME })).toBeVisible()

  await page.keyboard.press("ArrowLeft")
  await expect(dialog.getByRole("heading", { name: previousName })).toBeVisible()

  const stage = dialog.locator(".touch-pan-y")
  const box = await stage.boundingBox()
  expect(box).toBeTruthy()
  if (box) {
    const y = box.y + box.height / 2
    const startX = box.x + box.width * 0.7
    const endX = box.x + box.width * 0.25
    await stage.dispatchEvent("pointerdown", {
      clientX: startX,
      clientY: y,
      pointerType: "touch",
      button: 0,
    })
    await stage.dispatchEvent("pointerup", {
      clientX: endX,
      clientY: y,
      pointerType: "touch",
      button: 0,
    })
  }
  await expect(dialog.getByRole("heading", { name: HOLIDAY_NAME })).toBeVisible()

  await dialog.getByRole("button", { name: "Close" }).click()
  await expect(page.getByRole("dialog")).toHaveCount(0)
  await expect(
    main.getByRole("link", { name: `Open ${HOLIDAY_NAME}` })
  ).toBeVisible()
})

test("opens a video in the lightbox without leaving the gallery", async ({
  page,
}) => {
  await page.goto("/files")
  const main = page.getByRole("main")

  await main.getByRole("link", { name: `Open ${CLIP_NAME}` }).click()
  await expect(page).toHaveURL(/\/files$/)

  const dialog = page.getByRole("dialog")
  await expect(dialog.getByRole("heading", { name: CLIP_NAME })).toBeVisible()
  await expect(
    dialog
      .locator("video")
      .or(dialog.getByText("This file cannot be previewed here."))
  ).toBeVisible()

  await page.keyboard.press("Escape")
  await expect(page.getByRole("dialog")).toHaveCount(0)
})
