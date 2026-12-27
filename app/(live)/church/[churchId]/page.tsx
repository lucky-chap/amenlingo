"use client"
import { use } from "react"
import { useQuery } from "convex/react"
import { api } from "@/convex/_generated/api"
import { Notice } from "@/components/header"
import { StudyLoading } from "@/components/study-loading"
import Library from "@/components/library"

export default function ChurchLibrary({
  params,
}: {
  params: Promise<{ churchId: string }>
}) {
  const { churchId } = use(params)
  const church = useQuery(api.rooms.church, { id: churchId })
  if (church === undefined) return <StudyLoading lang="en" view="library" />
  if (!church) return <Notice>Church library unavailable.</Notice>
  return <Library churchId={church.id} name={church.name} />
}
