export function workosConfigured() {
  return !!(
    process.env.WORKOS_CLIENT_ID &&
    process.env.NEXT_PUBLIC_WORKOS_REDIRECT_URI &&
    (process.env.WORKOS_COOKIE_PASSWORD?.length ?? 0) >= 32
  )
}
