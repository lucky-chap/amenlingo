// Give the local CLI its own project and home. The user's cloud selection
// stays in the root .env.local, and live edits reach Convex via the functions path.
import { spawn } from "node:child_process"
import { mkdirSync, symlinkSync, writeFileSync } from "node:fs"
import { resolve } from "node:path"

const cwd = resolve(".convex/standalone")
const home = resolve(cwd, "home")
mkdirSync(home, { recursive: true })
writeFileSync(
  resolve(cwd, "convex.json"),
  JSON.stringify({ functions: "../../convex/" })
)
for (const path of ["node_modules", "tsconfig.json", "package.json"]) {
  try {
    symlinkSync(
      resolve(path),
      resolve(cwd, path),
      path.endsWith(".json") ? "file" : "junction"
    )
  } catch (error) {
    if (error.code !== "EEXIST") throw error
  }
}
const env = { ...process.env, HOME: home, CONVEX_DISABLE_TELEMETRY: "1" }
for (const key of Object.keys(env)) {
  if (/^(NEXT_PUBLIC_)?CONVEX_/.test(key) && key !== "CONVEX_DISABLE_TELEMETRY")
    delete env[key]
}
const server = spawn(
  process.execPath,
  [
    "node_modules/convex/bin/main.js",
    "dev",
    "--start",
    "node ../../scripts/frontend.mjs",
  ],
  { cwd, env, stdio: ["ignore", "inherit", "inherit"] }
)
server.on("exit", (code) => {
  process.exitCode = code ?? 1
})
for (const signal of ["SIGINT", "SIGTERM"]) {
  process.on(signal, () => server.kill("SIGINT"))
}
