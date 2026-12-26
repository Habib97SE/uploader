import { expect, test } from "@playwright/test"

import { AUTH_URL, E2E_RECOVERY_CODE } from "../helpers"
import { seedLoginDatabase } from "../seed-auth"

test("a session alone cannot rotate recovery codes; a passkey can", async ({
  context,
  page,
}) => {
  await page.request.get("/api/auth/status")
  await seedLoginDatabase()

  const cdp = await context.newCDPSession(page)
  await cdp.send("WebAuthn.enable")
  await cdp.send("WebAuthn.addVirtualAuthenticator", {
    options: {
      protocol: "ctap2",
      transport: "internal",
      hasResidentKey: true,
      hasUserVerification: true,
      isUserVerified: true,
      automaticPresenceSimulation: true,
    },
  })

  await page.goto("/login")
  await page.getByRole("button", { name: "Use a recovery code" }).click()
  await page.getByPlaceholder("XXXX-XXXX-XXXX").fill(E2E_RECOVERY_CODE)
  await page.getByRole("button", { name: "Unlock with recovery code" }).click()
  await expect(page).toHaveURL(/\/security$/)
  await expect(page.getByText("(this session)")).toBeVisible()

  // The recovery sign-in may add one passkey without approval.
  await page.getByRole("button", { name: "Add this device" }).click()
  await expect(page.getByRole("button", { name: /^Remove / })).toHaveCount(2)

  // The same cookie, used without a passkey, gets a challenge and no codes.
  const bare = await page.request.post("/api/auth/recovery", {
    headers: { origin: AUTH_URL },
    data: { rotate: true },
  })
  expect(bare.status()).toBe(403)
  expect(await bare.json()).not.toHaveProperty("recoveryCodes")

  await page.getByRole("button", { name: "Create new recovery codes" }).click()
  await expect(page.getByText(/^[A-Z2-9]{4}-[A-Z2-9]{4}-[A-Z2-9]{4}$/)).toHaveCount(8)
})
