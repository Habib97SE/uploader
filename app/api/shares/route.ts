import {
  handleCreateShare,
  handleListShares,
} from "@/features/shares/server"

export async function GET(request: Request) {
  return handleListShares(request)
}

export async function POST(request: Request) {
  return handleCreateShare(request)
}
