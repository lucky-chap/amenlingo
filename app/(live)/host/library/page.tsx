"use client"
import { useQuery } from "convex/react"
import { api } from "@/convex/_generated/api"
import Library from "@/components/library"
import { HostLoading } from "../host-loading"

export default function HostLibrary() {
  const profile = useQuery(api.rooms.hostProfile)
  if (!profile?.churchId || !profile.churchName)
    return <HostLoading message="Opening your library…" />
  return <Library name={profile.churchName} />
}
