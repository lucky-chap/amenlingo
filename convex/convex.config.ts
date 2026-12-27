import workflow from "@convex-dev/workflow/convex.config.js"
import rateLimiter from "@convex-dev/rate-limiter/convex.config.js"
import { defineApp } from "convex/server"

import { v } from "convex/values"

const app = defineApp({
  env: {
    WORKOS_ENVIRONMENT_CLIENT_ID: v.string(),
    WORKOS_CLIENT_ID: v.optional(v.string()),
    ASSEMBLYAI_API_KEY: v.optional(v.string()),
    CLOUDFLARE_ACCOUNT_ID: v.optional(v.string()),
    CLOUDFLARE_API_TOKEN: v.optional(v.string()),
    CLOUDFLARE_AI_MODEL: v.optional(v.string()),
    SUPERMEMORY_API_KEY: v.optional(v.string()),
    SERMON_NAMESPACE: v.optional(v.string()),
    LIVEKIT_URL: v.optional(v.string()),
    LIVEKIT_API_KEY: v.optional(v.string()),
    LIVEKIT_API_SECRET: v.optional(v.string()),
    AUDIO_GRACE_MINUTES: v.optional(v.string()),
    TTS_DELIVERY: v.optional(v.string()),
  },
})
app.use(rateLimiter)
app.use(workflow)
export default app
