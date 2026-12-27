"use client"

import { useState } from "react"
import { ChurchForm } from "./church-form"
import Link from "next/link"
import { ArrowUpRight, Plus, Church } from "lucide-react"
import { useQuery, useMutation } from "convex/react"
import { api } from "@/convex/_generated/api"
import { HostLoading } from "./host-loading"

export default function Dashboard() {
  const profile = useQuery(api.rooms.hostProfile)
  const [share, setShare] = useState("")
  const [editing, setEditing] = useState(false)
  const services = useQuery(api.rooms.myServices)
  const setVisibility = useMutation(api.study.setDemoVisibility)
  const [saving, setSaving] = useState(false)
  const [failed, setFailed] = useState(false)
  if (!services || !profile?.churchName)
    return <HostLoading message="Finding your live services…" />
  const churchPath = "/church/" + profile.churchId
  if (editing)
    return (
      <ChurchForm
        initial={profile.churchName}
        onClose={() => setEditing(false)}
      />
    )
  return (
    <section className="host-overview">
      <div className="host-heading">
        <div>
          <div className="church-heading">
            <Church size={18} aria-hidden="true" />
            <bdi>{profile.churchName}</bdi>
            <button
              type="button"
              className="text-link"
              onClick={() => setEditing(true)}
            >
              Edit name
            </button>
          </div>
          <h1>Your services</h1>
        </div>
        <Link className="button primary" href="/host/new">
          <Plus size={18} />
          New service
        </Link>
      </div>
      <div className="card">
        <h2>Live now</h2>
        {!services.length ? (
          <p>
            No services are live. Start one to get a listener link and QR code.
          </p>
        ) : (
          services.map((service) => (
            <Link
              key={service.code}
              className="host-entry"
              href={"/host/" + service.code}
            >
              <span>
                <strong>{service.title}</strong>
                <br />
                {service.code} · Started{" "}
                {new Date(service.date).toLocaleTimeString([], {
                  hour: "numeric",
                  minute: "2-digit",
                })}
              </span>
              <span className="text-link">
                Resume <ArrowUpRight size={16} />
              </span>
            </Link>
          ))
        )}
      </div>
      <div className="host-cards">
        <div className="card">
          <h2>My archive</h2>
          <p>
            Review past services and keep private notes alongside each public
            study guide.
          </p>
          <Link className="text-link" href="/host/archive">
            Open archive →
          </Link>
        </div>
        <div className="card">
          <h2>Church library</h2>
          <Link className="text-link" href="/host/library">
            Manage sermons →
          </Link>
          <div className="actions">
            <Link className="text-link" href={churchPath}>
              Public church page ↗
            </Link>
            <button
              className="outline"
              onClick={async () => {
                const url = location.origin + churchPath
                try {
                  await navigator.clipboard.writeText(url)
                  setShare("copied")
                  setTimeout(() => setShare(""), 2000)
                } catch {
                  setShare(url)
                }
              }}
            >
              {share === "copied" ? "Copied" : "Copy church link"}
            </button>
          </div>
          {share && share !== "copied" && (
            <input
              aria-label="Church link"
              readOnly
              value={share}
              onFocus={(e) => e.target.select()}
            />
          )}
          <p>
            Show demo sermons in your library and on your public church page.
          </p>
          <button
            className="outline"
            role="switch"
            aria-label="Show demo sermons"
            aria-checked={profile.showDemos}
            disabled={saving}
            onClick={async () => {
              setSaving(true)
              setFailed(false)
              try {
                await setVisibility({ visible: !profile.showDemos })
              } catch {
                setFailed(true)
              } finally {
                setSaving(false)
              }
            }}
          >
            <span aria-hidden="true" className="demo-switch" />
            {saving
              ? "Saving…"
              : profile.showDemos
                ? "Demo sermons on"
                : "Demo sermons off"}
          </button>
          {failed && (
            <p role="alert">
              Couldn’t update demo visibility. Please try again.
            </p>
          )}
        </div>
      </div>
    </section>
  )
}
