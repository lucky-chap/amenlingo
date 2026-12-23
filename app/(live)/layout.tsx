"use client"

import { useState } from "react"
import {
  ConvexProvider,
  ConvexReactClient,
  useConvexConnectionState,
} from "convex/react"
import { Header, Notice } from "@/components/header"

function Connection({ children }: { children: React.ReactNode }) {
  const status = useConvexConnectionState()
  return (
    <>
      {!status.isWebSocketConnected && status.connectionRetries > 0 && (
        <p className="warning" role="status">
          Trying to reconnect to the service…
        </p>
      )}
      {children}
    </>
  )
}

export default function LiveLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const [client] = useState(() => {
    const url = process.env.NEXT_PUBLIC_CONVEX_URL
    return url ? new ConvexReactClient(url) : null
  })
  return (
    <>
      <Header />
      <main className="room">
        {client ? (
          <ConvexProvider client={client}>
            <Connection>{children}</Connection>
          </ConvexProvider>
        ) : (
          <Notice>
            Live services need a Convex connection. The sample sermon is
            available from home.
          </Notice>
        )}
      </main>
    </>
  )
}
