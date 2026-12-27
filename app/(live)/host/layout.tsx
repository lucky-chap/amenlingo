import {
  getSignInUrl,
  getSignUpUrl,
  withAuth,
  signOut,
} from "@workos-inc/authkit-nextjs"
import { AuthKitProvider } from "@workos-inc/authkit-nextjs/components"
import { redirect } from "next/navigation"
import { Notice } from "@/components/header"
import { workosConfigured } from "@/lib/workos"
import { HostSession } from "./session"
import "./host.css"

export default async function HostLayout({
  children,
}: {
  children: React.ReactNode
}) {
  if (!workosConfigured())
    return (
      <Notice>
        <h1>Host sign-in is unavailable</h1>Set up WorkOS for this site to start
        a service. Listeners can still join with a code.
      </Notice>
    )
  const { user } = await withAuth()
  if (!user)
    return (
      <section className="notice card">
        <h1>Host a service</h1>
        <p>
          Sign in to start a service, resume from another device or review your
          past services.
        </p>
        <form
          action={async () => {
            "use server"
            redirect(await getSignInUrl())
          }}
        >
          <button className="primary">Sign in</button>
        </form>
        <form
          action={async () => {
            "use server"
            redirect(await getSignUpUrl())
          }}
        >
          <button className="text-link">Create an account</button>
        </form>
      </section>
    )
  return (
    <AuthKitProvider>
      <HostSession
        logout={async () => {
          "use server"
          await signOut()
        }}
      >
        {children}
      </HostSession>
    </AuthKitProvider>
  )
}
