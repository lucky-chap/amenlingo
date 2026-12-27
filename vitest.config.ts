import { defineConfig } from "vitest/config"

export default defineConfig({
  test: {
    environment: "edge-runtime",
    env: {
      WORKOS_CLIENT_ID: "client_test_app",
      WORKOS_ENVIRONMENT_CLIENT_ID: "client_test_environment",
    },
  },
})
