import "server-only"

import { redirect } from "next/navigation"

import { getSession } from "@/features/auth/server/session"

export async function requireSession() {
  const session = await getSession()
  if (!session) {
    redirect("/login")
  }
  return session
}

export async function requireApiSession() {
  const session = await getSession()
  if (!session) {
    return Response.json({ error: "Sign in required" }, { status: 401 })
  }
  return null
}
