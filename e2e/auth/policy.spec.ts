import { expect, test } from "@playwright/test"

test("login page runs under the script policy without violations", async ({
  page,
}) => {
  const violations: string[] = []
  page.on("console", (message) => {
    if (message.text().includes("Content Security Policy")) {
      violations.push(message.text())
    }
  })

  const response = await page.goto("/login")
  const policy = response?.headers()["content-security-policy"] ?? ""
  const scriptSources = policy
    .split("; ")
    .find((part) => part.startsWith("script-src"))

  expect(scriptSources).toContain("'nonce-")
  expect(scriptSources).not.toContain("'unsafe-inline'")
  await expect(page.getByText("Checking this gallery…")).toBeHidden()
  expect(violations).toEqual([])
})

test("a made-up session cookie does not reveal the bucket name", async ({
  request,
}) => {
  const response = await request.get("/files", {
    headers: { cookie: "gallery_session=made-up" },
    maxRedirects: 0,
  })

  expect(await response.text()).not.toContain("e2e-gallery")
})
