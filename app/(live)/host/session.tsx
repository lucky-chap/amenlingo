"use client"

import { useAccessToken, useAuth } from "@workos-inc/authkit-nextjs/components"
import {
  ConvexProviderWithAuth,
  useConvex,
  useConvexAuth,
  useConvexConnectionState,
  useQuery,
} from "convex/react"
import { useCallback } from "react"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { api } from "@/convex/_generated/api"
import { ChurchForm } from "./church-form"
import { ArchiveLoading, HostLoading } from "./host-loading"
import { Notice } from "@/components/header"

function useWorkOS() {
  const { user, loading } = useAuth()
  const { getAccessToken, refresh } = useAccessToken()
  const fetchAccessToken = useCallback(
    async ({ forceRefreshToken }: { forceRefreshToken: boolean }) => {
      if (!user) return null
      try {
        return (
          (await (forceRefreshToken ? refresh() : getAccessToken())) ?? null
        )
      } catch {
        return null
      }
    },
    [user, getAccessToken, refresh]
  )
  return { isLoading: loading, isAuthenticated: !!user, fetchAccessToken }
}

type Props = { children: React.ReactNode; logout: () => Promise<void> }

export function HostSession(props: Props) {
  const client = useConvex()
  return (
    <ConvexProviderWithAuth client={client} useAuth={useWorkOS}>
      <Workspace {...props} />
    </ConvexProviderWithAuth>
  )
}

function Workspace({ children, logout }: Props) {
  const { isLoading, isAuthenticated } = useConvexAuth()
  const { user, loading } = useAuth()
  const { isWebSocketConnected } = useConvexConnectionState()
  const profile = useQuery(api.rooms.hostProfile, isAuthenticated ? {} : "skip")
  const path = usePathname()
  const Loading = path === "/host/archive" ? ArchiveLoading : HostLoading
  if (loading) return <Loading message="Checking your sign-in…" />
  if (isLoading || (isAuthenticated && profile === undefined))
    return (
      <Loading
        message={
          !isWebSocketConnected
            ? "Connecting to your dashboard…"
            : isLoading
              ? "Verifying your session…"
              : "Checking host access…"
        }
      />
    )
  return (
    <>
      <div className="host-bar">
        <nav aria-label="Host dashboard">
          <Link
            href="/host"
            aria-current={path === "/host" ? "page" : undefined}
          >
            Overview
          </Link>
          {isAuthenticated && profile && (
            <Link
              href="/host/library"
              aria-current={path === "/host/library" ? "page" : undefined}
            >
              Library
            </Link>
          )}
          <Link
            href="/host/archive"
            aria-current={path === "/host/archive" ? "page" : undefined}
          >
            My archive
          </Link>
        </nav>
        <form action={logout}>
          <span className="muted">{user?.email}</span>
          <button className="text-link">Sign out</button>
        </form>
      </div>
      {!isAuthenticated || !profile ? (
        <Notice>
          Could not verify your host account. Sign out and try again.
        </Notice>
      ) : !profile.churchName &&
        (path === "/host" ||
          path === "/host/new" ||
          path === "/host/library") ? (
        <ChurchForm />
      ) : (
        children
      )}
    </>
  )
}
