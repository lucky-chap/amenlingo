"use client"

import { use } from "react"
import { useQuery, useConvexConnectionState } from "convex/react"
import { api } from "@/convex/_generated/api"
import { Notice } from "@/components/header"
import { Reader } from "@/components/reader"

export default function Listen({
  params,
}: {
  params: Promise<{ code: string }>
}) {
  const { code } = use(params)
  const { isWebSocketConnected } = useConvexConnectionState()
  const room = useQuery(api.rooms.watch, { code: code.toUpperCase() })
  if (room === undefined)
    return (
      <p className="center connecting" role="status">
        Joining service…
      </p>
    )
  if (!room)
    return (
      <Notice>
        Service not found. Check the code with your host. Rooms expire after six
        hours.
      </Notice>
    )
  return (
    <Reader
      key={code}
      code={code.toUpperCase()}
      room={room}
      connected={isWebSocketConnected}
    />
  )
}
