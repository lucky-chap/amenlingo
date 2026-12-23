# Hackathon log

- **Project:** SermonBridge
- **Event:** Build Break
- **What it does:** Shares captions, the original English microphone and AI-spoken French and Spanish translations with listeners who join by code, link or QR.
- **Live app:** not deployed
- **Repo:** none
- **Frontend:** not deployed
- **Convex deployment:** unknown
- **Components:** @convex-dev/rate-limiter
- **Partner stack:** convex, assemblyai, sentry
- **Convex features:** schema, tables, indexes, queries, mutations, actions, file storage, realtime queries, scheduled functions, registered component
- **Auth:** none
- **AI models:** assemblyai-stt-3-7-realtime, assemblyai-tts-1-1, llama-3.3-70b-versatile (optional Groq)
- **Started:** 2026-12-23T10:40:50Z
- **Last updated:** 2026-12-23T14:51:51Z

## Partner evidence

- **Convex:** Realtime rooms and channel subscriptions share captions and ordered clips. Mutations store WAV files and metadata together. Scheduled functions expire audio and rooms. Rate limiting covers creation, publishing and provider use (`convex/rooms.ts`, `convex/audio.ts`, `convex/access.ts`, `convex/convex.config.ts`).
- **AssemblyAI:** When configured, the host streams PCM using a temporary token and the server synthesizes translated turns. Token issuance worked in cloud development. Transcription and synthesis tests used simulated responses (`lib/live-mic.ts`, `convex/providers.ts`, `convex/speech.ts`).
- **Sentry:** Optional browser events report a screen and a fixed issue category. Live delivery remains untested (`lib/report.ts`, `app/error.tsx`, `components/publisher.tsx`).

## Log

### 2026-12-23
Started with a Next.js App Router template (`app/page.tsx`, `app/layout.tsx`) and an empty Convex backend.
The start time is the original page’s modification time, before the initial commit.

### 2026-12-23 - V1 local prototype
Hosts share a code, link or QR code and publish typed or spoken English phrases. Convex sends captions to listeners. Each browser can read them aloud, and the preacher’s audio stays out of the room (`components/publisher.tsx`, `hooks/use-microphone.ts`, `hooks/use-speech.ts`).
Hosts can supply translations or enable the browser’s Translator API. The sample uses seven prepared lines in three languages (`lib/translation.ts`, `lib/service.ts`, `app/demo/page.tsx`).
Two browser sessions verified joining, receiving captions, switching languages and ending a service on local Convex. The development client also connected to Convex Cloud. The full cloud room flow remains unverified (`scripts/local.mjs`, `app/(live)/layout.tsx`).
Microphone input, automatic translation and speech playback were tested with simulated browser APIs. Ten tests, typechecking, lint and the production build passed locally (`tests/rooms.test.ts`, `tests/translation.test.ts`).

### 2026-12-23 - 02f01a1
V2 uses one microphone for live transcription and original English WAV clips. Optional Groq translation and AssemblyAI speech run once per language for the room. The listener can pause, switch languages, jump to live or choose a labeled browser fallback (`public/pcm-worklet.js`, `convex/speech.ts`, `components/channel.tsx`, `lib/player.ts`).
The local Convex preview passed room creation, sample caption delivery in French and room ending. All 24 tests, typechecking, lint and production build passed (`tests/microphone.test.ts`, `tests/pipeline.test.ts`, `tests/player.test.ts`).
A separate Chromium rehearsal used synthetic mic input, three listener contexts, simulated providers and in-memory Convex. Over 128.5 seconds of audio it published 25 unique turns despite repeated finals and a forced reconnect. It exercised pause, return to live and language switching.
From the first PCM frame, first captions appeared in 5.03–5.07 s. Web Audio scheduled English at 0.985 s, French at 5.152 s and Spanish at 5.150 s. The fixture finalized every five seconds. See [measurement details](README.md#verification).
A physical mic, separate phones, live model quality, real headphone latency and Sentry delivery still need verification. The frontend ran locally.

### 2026-12-23 - working tree
The host shows the connected backend and provider settings. English mic uploads now buffer short stalls and report gaps separately from transcription errors. The listener can download up to three English clips concurrently and plays them in order (`components/host-settings.tsx`, `lib/original-uploads.ts`, `lib/player.ts`).
Two Chromium sessions used Convex Cloud development with a synthetic microphone. The host received a real AssemblyAI token and the test intercepted the speech socket. With acknowledgments held for 4.4 s, all 13 English clips reached Web Audio in the final run. Capture-to-scheduled-playback delay grew from 5.97 s to 16.29 s. An earlier run had six download timeouts. Physical headphone latency and live translated audio remain unverified.
French and Spanish readers now keep the last translated caption visible and show only their selected language in history. Translated audio downloads have 25 seconds to finish. Gap warnings clear after a later clip finishes playing (`components/reader.tsx`, `components/channel.tsx`, `lib/player.ts`).
The mic warns after 30 seconds without captions and allows extra time when it detects sound. Normal stops allow up to eight seconds for buffered uploads. Ending the service stops capture immediately. Convex discards late clips after checking host authorization (`lib/live-mic.ts`, `convex/access.ts`, `convex/audio.ts`).
Live rooms request headphone playback on join. French and Spanish share completed turns and show the caption for the playing translation. Switching mid-clip restarts that turn in the new language. A browser may require a tap (`components/reader.tsx`, `components/channel.tsx`, `lib/player.ts`).
Server translations now allow 1,200 characters and speech synthesis has a 22-second timeout. Tests used simulated providers for expanded Spanish text and simulated playback for language switching and blocked autoplay. The reported Spanish generation failure remains unconfirmed with live providers (`convex/providers.ts`, `tests/pipeline.test.ts`, `tests/player.test.ts`).
All 47 tests, typechecking, lint and the production build passed locally. Tests cover delayed recognition, upload recovery, out-of-order downloads, caption language and late uploads after shutdown (`tests/microphone.test.ts`, `tests/player.test.ts`, `tests/reader.test.ts`, `tests/pipeline.test.ts`). Repeated WebSocket reconnects and delays on long translations still need investigation. Continuous audio streaming remains planned.
