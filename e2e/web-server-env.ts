export function e2eWebServerEnv(
  overrides: Record<string, string>
): Record<string, string> {
  return {
    GITHUB_TOKEN: "",
    GH_TOKEN: "",
    VERCEL_TOKEN: "",
    ...overrides,
  }
}
