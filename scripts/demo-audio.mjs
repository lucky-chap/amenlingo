// Run with node --env-file=.env.local scripts/demo-audio.mjs (Node 22.18+).
import { mkdir, readFile, writeFile } from "node:fs/promises"
import { createHash } from "node:crypto"
import { setTimeout as delay } from "node:timers/promises"
import { storm, neighbor } from "../lib/sermons.ts"

const dir = new URL("../public/demo-audio/", import.meta.url)
await mkdir(dir, { recursive: true })
const model = "assemblyai-tts-1-1"
const languages = { en: "english", fr: "french", es: "spanish" }
const verify = process.argv.includes("--check")
const manifest = new URL("clips.json", dir)
const clips = JSON.parse(await readFile(manifest, "utf8").catch(() => "{}"))
let total = 0
for (const [name, sermon] of Object.entries({ storm, neighbor })) {
  for (const caption of sermon.captions) {
    for (const [lang, language] of Object.entries(languages)) {
      const text = caption[lang]
      const file = `${name}-${lang}-${caption.sequence}.mp3`
      const url = new URL(file, dir)
      const hash = createHash("sha256")
        .update(JSON.stringify([text, language, model]))
        .digest("hex")
      total++
      if (
        clips[file] === hash &&
        (await readFile(url).catch(() => null))?.length > 1000
      )
        continue
      if (verify) throw Error("Missing or outdated demo audio: " + file)
      if (!process.env.ASSEMBLYAI_API_KEY) throw Error("Missing AssemblyAI key")
      for (let attempt = 0; ; attempt++) {
        const response = await fetch(
          "https://tts.us.assemblyai.com/v1/speech",
          {
            method: "POST",
            redirect: "error",
            signal: AbortSignal.timeout(30000),
            headers: {
              Authorization: process.env.ASSEMBLYAI_API_KEY,
              "Content-Type": "application/json",
            },
            body: JSON.stringify({
              text,
              language,
              model_id: model,
              encoding: "mp3",
              sample_rate: 24000,
              bit_rate: 48000,
              stream: false,
            }),
          }
        )
        if ([429, 503].includes(response.status) && attempt < 3) {
          await delay(2000 * 2 ** attempt)
          continue
        }
        if (
          !response.ok ||
          !response.headers.get("content-type")?.startsWith("audio/mpeg")
        )
          throw Error("Demo speech request failed: " + response.status)
        const data = Buffer.from(await response.arrayBuffer())
        if (data.length < 1000 || data.length > 4000000)
          throw Error("Unexpected clip size")
        await writeFile(url, data)
        clips[file] = hash
        await writeFile(manifest, JSON.stringify(clips, null, 2) + "\n")
        console.log(file, data.length)
        break
      }
    }
  }
}
console.log(total, "demo clips checked")
