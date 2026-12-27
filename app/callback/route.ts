import type { NextRequest } from "next/server"
import { handleAuth } from "@workos-inc/authkit-nextjs"
import { workosConfigured } from "@/lib/workos"

export function GET(request: NextRequest) {
  if (!workosConfigured())
    return new Response("Host sign-in is unavailable.", { status: 503 })
  return handleAuth({ returnPathname: "/host" })(request)
}
