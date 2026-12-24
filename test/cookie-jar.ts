export const cookieJar = new Map<string, string>()

export function resetCookieJar() {
  cookieJar.clear()
}

export function cookieStoreMock() {
  return {
    get(name: string) {
      const value = cookieJar.get(name)
      return value === undefined ? undefined : { name, value }
    },
    set(name: string, value: string) {
      if (!value) cookieJar.delete(name)
      else cookieJar.set(name, value)
    },
    has(name: string) {
      return cookieJar.has(name)
    },
  }
}
