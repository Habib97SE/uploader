import { expect, test } from "@playwright/test"

import { E2E_RECOVERY_CODE } from "../helpers"
import { seedLoginDatabase } from "../seed-auth"

test.describe.configure({ mode: "serial" })

test.beforeAll(async ({ request }) => {
  await request.get("/api/auth/status")
  await seedLoginDatabase()
})

test.beforeEach(async () => {
  await seedLoginDatabase()
})

async function signInWithRecovery(page: import("@playwright/test").Page) {
  await page.goto("/login")
  await page.getByRole("button", { name: "Use a recovery code" }).click()
  await page.getByPlaceholder("XXXX-XXXX-XXXX").fill(E2E_RECOVERY_CODE)
  await page.getByRole("button", { name: "Unlock with recovery code" }).click()
}

test("redirects signed-out visitors to login", async ({ page }) => {
  await page.goto("/")

  await expect(page).toHaveURL(/\/login$/)
  await expect(
    page.getByText("This gallery is private. Sign in to continue.")
  ).toBeVisible()
})

test("returns 401 for signed-out file previews", async ({ request }) => {
  const response = await request.get(
    "/api/files/preview?fileName=2024-06-15%2F1-holiday.jpg"
  )

  expect(response.status()).toBe(401)
  await expect(response.json()).resolves.toEqual({ error: "Sign in required" })
})

test("returns 401 for signed-out file thumbnails", async ({ request }) => {
  const response = await request.get(
    "/api/files/thumb?fileName=2024-06-15%2F1-holiday.jpg"
  )

  expect(response.status()).toBe(401)
  await expect(response.json()).resolves.toEqual({ error: "Sign in required" })
})

test("returns 401 for signed-out file downloads", async ({ request }) => {
  const response = await request.get(
    "/api/files/download?fileName=2024-06-15%2F1-holiday.jpg"
  )

  expect(response.status()).toBe(401)
  await expect(response.json()).resolves.toEqual({ error: "Sign in required" })
})

test("returns 401 for signed-out file deletes", async ({ request }) => {
  const response = await request.post("/api/files/delete", {
    data: { fileNames: ["2024-06-15/1-holiday.jpg"] },
  })

  expect(response.status()).toBe(401)
  await expect(response.json()).resolves.toEqual({ error: "Sign in required" })
})

test("signs in with a recovery code", async ({ page }) => {
  await signInWithRecovery(page)

  await expect(page).toHaveURL(/\/security$/)
  await expect(page.getByRole("heading", { name: "Security" })).toBeVisible()
  await expect(page.getByText("Mac")).toBeVisible()
})

test("rejects a reused recovery code", async ({ page }) => {
  await signInWithRecovery(page)
  await expect(page).toHaveURL(/\/security$/)

  await page.getByRole("button", { name: "Sign out", exact: true }).click()
  await expect(page).toHaveURL(/\/login$/)

  await signInWithRecovery(page)
  await expect(page.getByText("Could not continue")).toBeVisible()
  await expect(page.getByText("Invalid recovery code")).toBeVisible()
})

test("signs out and returns to the private gallery", async ({ page }) => {
  await signInWithRecovery(page)
  await expect(page).toHaveURL(/\/security$/)

  await page.goto("/")
  await expect(
    page.getByText(
      "Back up photos and videos from this iPhone to your private storage."
    )
  ).toBeVisible()

  await page.goto("/security")
  await page.getByRole("button", { name: "Sign out", exact: true }).click()
  await expect(page).toHaveURL(/\/login$/)

  await page.goto("/files")
  await expect(page).toHaveURL(/\/login$/)
})
