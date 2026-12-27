import { authkitProxy } from "@workos-inc/authkit-nextjs"
import {
  NextResponse,
  type NextFetchEvent,
  type NextRequest,
} from "next/server"
import { workosConfigured } from "./lib/workos"

const authenticate = authkitProxy()
export default function proxy(request: NextRequest, event: NextFetchEvent) {
  return workosConfigured() ? authenticate(request, event) : NextResponse.next()
}

export const config = { matcher: ["/host/:path*", "/callback"] }
