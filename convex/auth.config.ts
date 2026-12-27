import type { AuthConfig } from "convex/server"
import { env } from "./_generated/server"

const clientId = env.WORKOS_CLIENT_ID
// WorkOS discovery uses the environment's default client for all its apps.
const issuerClientId = env.WORKOS_ENVIRONMENT_CLIENT_ID
const jwks = `https://api.workos.com/sso/jwks/${issuerClientId}`

export default {
  providers: clientId
    ? [
        {
          type: "customJwt",
          issuer: "https://api.workos.com/",
          algorithm: "RS256",
          jwks,
          applicationID: clientId,
        },
        {
          type: "customJwt",
          issuer: `https://api.workos.com/user_management/${issuerClientId}`,
          algorithm: "RS256",
          jwks,
        },
      ]
    : [],
} satisfies AuthConfig
