import { expect, test } from "@playwright/test"

import { AUTH_URL, E2E_RECOVERY_CODE, HOLIDAY_FILE } from "../helpers"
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

test("lets a signed-out visitor open a share link without unlocking the gallery", async ({
  page,
  browser,
}) => {
  await signInWithRecovery(page)
  await expect(page).toHaveURL(/\/security$/)

  const created = await page.request.post("/api/shares", {
    headers: {
      origin: AUTH_URL,
      "content-type": "application/json",
    },
    data: { fileName: HOLIDAY_FILE, preset: "1d" },
  })
  expect(created.ok()).toBeTruthy()
  const body = (await created.json()) as { share: { path: string } }

  const visitor = await browser.newContext()
  const visitorPage = await visitor.newPage()
  await visitorPage.goto(body.share.path)
  await expect(
    visitorPage.getByRole("heading", { name: "holiday.jpg" })
  ).toBeVisible()
  await expect(
    visitorPage.getByRole("img", { name: "holiday.jpg" })
  ).toBeVisible()

  const media = await visitor.request.get(
    `${body.share.path.replace("/s/", "/api/shares/")}/media`
  )
  expect(media.ok()).toBeTruthy()

  const locked = await page.request.post("/api/shares", {
    headers: {
      origin: AUTH_URL,
      "content-type": "application/json",
    },
    data: { fileName: HOLIDAY_FILE, preset: "1d", pin: "2468" },
  })
  expect(locked.ok()).toBeTruthy()
  const lockedBody = (await locked.json()) as { share: { path: string } }
  const lockedVisitor = await browser.newContext()
  const lockedPage = await lockedVisitor.newPage()
  await lockedPage.goto(lockedBody.share.path)
  await expect(
    lockedPage.getByRole("heading", { name: "This shared link is locked" })
  ).toBeVisible()
  await lockedPage.getByLabel("Share PIN").fill("2468")
  await expect(lockedPage.getByRole("button", { name: "Unlock" })).toBeEnabled()
  await lockedPage.getByRole("button", { name: "Unlock" }).click()
  await expect(
    lockedPage.getByRole("heading", { name: "holiday.jpg" })
  ).toBeVisible()
  await lockedVisitor.close()


  await visitorPage.goto("/files")
  await expect(visitorPage).toHaveURL(/\/login$/)
  await visitor.close()
})

test("lets a signed-out visitor open a shared collection without unlocking the gallery", async ({
  page,
  browser,
}) => {
  await signInWithRecovery(page)
  await expect(page).toHaveURL(/\/security$/)

  const createdCollection = await page.request.post("/api/collections", {
    headers: {
      origin: AUTH_URL,
      "content-type": "application/json",
    },
    data: { name: `Auth share ${Date.now()}` },
  })
  expect(createdCollection.ok()).toBeTruthy()
  const collectionBody = (await createdCollection.json()) as {
    collection: { id: string; name: string }
  }

  const added = await page.request.post(
    `/api/collections/${collectionBody.collection.id}/items`,
    {
      headers: {
        origin: AUTH_URL,
        "content-type": "application/json",
      },
      data: { fileName: HOLIDAY_FILE },
    }
  )
  expect(added.ok()).toBeTruthy()

  const created = await page.request.post("/api/shares", {
    headers: {
      origin: AUTH_URL,
      "content-type": "application/json",
    },
    data: { collectionId: collectionBody.collection.id, preset: "1d" },
  })
  expect(created.ok()).toBeTruthy()
  const body = (await created.json()) as { share: { path: string } }

  const visitor = await browser.newContext()
  const visitorPage = await visitor.newPage()
  await visitorPage.goto(body.share.path)
  await expect(
    visitorPage.getByRole("heading", { name: collectionBody.collection.name })
  ).toBeVisible()
  await expect(
    visitorPage.getByRole("link", { name: "Open holiday.jpg" })
  ).toBeVisible()

  const media = await visitor.request.get(
    `${body.share.path.replace("/s/", "/api/shares/")}/media?fileName=${encodeURIComponent(HOLIDAY_FILE)}`
  )
  expect(media.ok()).toBeTruthy()

  const thumb = await visitor.request.get(
    `${body.share.path.replace("/s/", "/api/shares/")}/thumb?fileName=${encodeURIComponent(HOLIDAY_FILE)}`
  )
  expect(thumb.ok()).toBeTruthy()

  const outsider = await visitor.request.get(
    `${body.share.path.replace("/s/", "/api/shares/")}/media?fileName=${encodeURIComponent("2024-06-16/1-clip.mp4")}`
  )
  expect(outsider.status()).toBe(404)

  await visitorPage.goto("/files")
  await expect(visitorPage).toHaveURL(/\/login$/)
  await visitor.close()
})
