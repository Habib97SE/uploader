export async function POST() {
  return Response.json(
    { error: "Uploads now go directly to storage" },
    { status: 410 }
  )
}
