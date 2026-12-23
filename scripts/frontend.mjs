// Called from .convex/standalone after Convex has chosen a local port.
import { spawnSync } from "node:child_process"
import { loadEnvFile } from "node:process"

loadEnvFile(".env.local")
process.env.SERMON_LOCAL = "1"
if (new URL(process.env.NEXT_PUBLIC_CONVEX_URL).hostname !== "127.0.0.1") {
  throw Error("Expected a local Convex URL")
}
process.exitCode =
  spawnSync(
    process.execPath,
    ["node_modules/next/dist/bin/next", "dev", "--hostname", "127.0.0.1"],
    { cwd: "../..", stdio: "inherit" }
  ).status ?? 1
