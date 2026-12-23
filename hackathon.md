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
- **Last updated:** 2026-12-23T13:23:43Z

## Partner evidence

- **Convex:** Realtime rooms and channel subscriptions share captions and ordered clips. Mutations store WAV files and metadata together. Scheduled functions expire audio and rooms. Rate limiting covers creation, publishing and provider use (`convex/rooms.ts`, `convex/audio.ts`, `convex/access.ts`, `convex/convex.config.ts`).
- **AssemblyAI:** When configured, the host streams PCM using a temporary token and the server synthesizes translated turns. Tested with simulated responses only (`lib/live-mic.ts`, `convex/providers.ts`, `convex/speech.ts`).
- **Sentry:** Optional browser events report a screen and a fixed issue category. Live delivery remains untested (`lib/report.ts`, `app/error.tsx`, `components/publisher.tsx`).

## Log

### 2026-12-23
Started with a Next.js App Router template (`app/page.tsx`, `app/layout.tsx`) and an empty Convex backend.
The start time comes from the original page’s modification time. Git history is unavailable, so the date is provisional.

### 2026-12-23 - V1 local prototype
Hosts share a code, link or QR code and publish typed or spoken English phrases. Convex sends captions to listeners. Each browser can read them aloud, and the preacher’s audio stays out of the room (`components/publisher.tsx`, `hooks/use-microphone.ts`, `hooks/use-speech.ts`).
Hosts can supply translations or enable the browser’s Translator API. The sample uses seven prepared lines in three languages (`lib/translation.ts`, `lib/service.ts`, `app/demo/page.tsx`).
Two browser sessions verified joining, receiving captions, switching languages and ending a service on local Convex. The development client also connected to Convex Cloud. The full cloud room flow remains unverified (`scripts/local.mjs`, `app/(live)/layout.tsx`).
Microphone input, automatic translation and speech playback were tested with simulated browser APIs. Ten tests, typechecking, lint and the production build passed locally (`tests/rooms.test.ts`, `tests/translation.test.ts`).

### 2026-12-23 - working tree
V2 uses one microphone for live transcription and original English WAV clips. Optional Groq translation and AssemblyAI speech run once per language for the room. The listener can pause, switch languages, jump to live or choose a labeled browser fallback (`public/pcm-worklet.js`, `convex/speech.ts`, `components/channel.tsx`, `lib/player.ts`).
The local Convex preview passed room creation, sample caption delivery in French and room ending. All 24 tests, typechecking, lint and production build passed (`tests/microphone.test.ts`, `tests/pipeline.test.ts`, `tests/player.test.ts`).
A separate Chromium rehearsal used synthetic mic input, three listener contexts, simulated providers and in-memory Convex. Over 128.5 seconds of audio it published 25 unique turns despite repeated finals and a forced reconnect. It exercised pause, return to live and language switching.
From the first PCM frame, first captions appeared in 5.03–5.07 s. Web Audio scheduled English at 0.985 s, French at 5.152 s and Spanish at 5.150 s. The fixture finalized every five seconds. See [measurement details](README.md#verification).
A physical mic, separate phones, live model quality, real headphone latency and Sentry delivery still need verification. V2 remains local.
