# Hackathon log

- **Project:** AmenLingo
- **Event:** Build Break
- **What it does:** Congregants scan a QR code to follow a live English sermon on their phones with captions and audio in English, French or Spanish captions and audio, then revisit it through a multilingual study guide.
- **Live app:** https://amenlingo.vercel.app
- **Repo:** https://github.com/lucky-chap/amenlingo
- **Frontend:** Vercel
- **Convex deployment:** https://glad-civet-826.convex.cloud
- **Components:** @convex-dev/rate-limiter, @convex-dev/workflow
- **Partner stack:** convex, workos, assemblyai, supermemory, sentry
- **Convex features:** schema, tables, indexes, queries, mutations, actions, file storage, realtime queries, scheduled functions, full-text search, registered components
- **Auth:** WorkOS
- **AI models:** assemblyai-stt-3-7-realtime, assemblyai-tts-1-1, granite-4.0-h-micro (optional Cloudflare Workers AI)
- **Started:** 2026-12-23T10:40:50Z
- **Last updated:** 2026-12-27T21:54:45Z

## Partner evidence

- **Convex:** Interpreter invites and expiring assignments, room-scoped glossaries, full transcripts, indexed passage search, durable guide writing with owner controls and internal recovery and anonymous listener heartbeats use Convex. Realtime rooms and channel subscriptions share captions and ordered clips. Mutations store MP3 or WAV files and metadata together. Scheduled functions expire audio and rooms. Rate limiting covers creation, publishing and provider use (`convex/rooms.ts`, `convex/audio.ts`, `convex/study.ts`, `convex/access.ts`, `convex/convex.config.ts`).
- **WorkOS:** AuthKit handles host sign-in and registration with a Next.js proxy and callback. Convex checks host ownership and restricts private notes (`proxy.ts`, `app/callback/route.ts`, `convex/auth.config.ts`, `convex/access.ts`). The builder confirmed sign-in, dashboard access, logout and private archive isolation across two accounts.
- **AssemblyAI:** When configured, the host streams PCM using a temporary token and the server synthesizes translated turns. Token issuance worked in cloud development. Transcription and synthesis tests used simulated responses (`lib/live-mic.ts`, `convex/providers.ts`, `convex/speech.ts`).
- **Supermemory:** A direct live search retrieved all five public demo adaptations in a separate namespace. The builder confirmed live indexing and retrieval across two services. Automated upload tests use simulated responses (`convex/study.ts`, `tests/rooms.test.ts`).
- **Sentry:** We used the Sentry browser SDK to report microphone, upload, caption, playback and page errors when a DSN is configured. A simulated request confirmed that the event included the screen and error category without sermon text or a room code. The local DSN passed a simulated delivery check. The builder confirmed receipt of a live error event in Sentry (`lib/report.ts`, `lib/live-mic.ts`, `lib/original-uploads.ts`, `components/publisher.tsx`, `lib/player.ts`, `app/error.tsx`).

## Verification status

The [seven builder confirmations](#2026-12-27---builder-confirmations) and [two-phone playback check](#2026-12-27---two-phone-playback-and-video-demo) cover the latest reported results. The dated entries below describe what each test established at the time. The public site uses Convex development.

The [French interpreter pilot](HUMAN_HANDOFF.md) is on hold. The LiveKit playback and failover check covered the service audio path. Testing a volunteer takeover and revoking the interpreter’s microphone access are separate checks.

## Log

### 2026-12-23

Started with a Next.js App Router template (`app/page.tsx`, `app/layout.tsx`) and an empty Convex backend.
The start time is the original page’s modification time, before the initial commit.

### 2026-12-23 - V1 local prototype

Hosts share a code, link or QR code and publish typed or spoken English phrases. Convex sends captions to listeners. Each browser can read them aloud, and the preacher’s audio stays out of the room (`components/publisher.tsx`, `hooks/use-microphone.ts`, `hooks/use-speech.ts`).
Hosts can supply translations or enable the browser’s Translator API. The sample uses seven prepared lines in three languages (`lib/translation.ts`, `lib/service.ts`, `app/demo/page.tsx`).
Two browser sessions verified joining, receiving captions, switching languages and ending a service on local Convex. The development client also connected to Convex Cloud. The full cloud room flow was unverified in this check (`scripts/local.mjs`, `app/(live)/layout.tsx`).
Microphone input, automatic translation and speech playback were tested with simulated browser APIs. Ten tests, typechecking, lint and the production build passed locally (`tests/rooms.test.ts`, `tests/translation.test.ts`).

### 2026-12-23 - 02f01a1

V2 uses one microphone for live transcription and original English WAV clips. Optional Groq translation and AssemblyAI speech run once per language for the room. The listener can pause, switch languages, jump to live or choose a labeled browser fallback (`public/pcm-worklet.js`, `convex/speech.ts`, `components/channel.tsx`, `lib/player.ts`).
The local Convex preview passed room creation, sample caption delivery in French and room ending. All 24 tests, typechecking, lint and production build passed (`tests/microphone.test.ts`, `tests/pipeline.test.ts`, `tests/player.test.ts`).
A separate Chromium rehearsal used synthetic mic input, three listener contexts, simulated providers and in-memory Convex. Over 128.5 seconds of audio it published 25 unique turns despite repeated finals and a forced reconnect. It exercised pause, return to live and language switching.
From the first PCM frame, first captions appeared in 5.03–5.07 s. Web Audio scheduled English at 0.985 s, French at 5.152 s and Spanish at 5.150 s. The fixture finalized every five seconds. See [measurement details](README.md#verification).
A physical mic, separate phones, live model quality, real headphone latency and Sentry delivery had yet to be verified. The frontend ran locally.

### 2026-12-23 - 5959a31

The host shows the connected backend and provider settings. English mic uploads now buffer short stalls and report gaps separately from transcription errors. The listener can download up to three English clips concurrently and plays them in order (`components/host-settings.tsx`, `lib/original-uploads.ts`, `lib/player.ts`).
Two Chromium sessions used Convex Cloud development with a synthetic microphone. The host received a real AssemblyAI token and the test intercepted the speech socket. With acknowledgments held for 4.4 s, all 13 English clips reached Web Audio in the final run. Capture-to-scheduled-playback delay grew from 5.97 s to 16.29 s. An earlier run had six download timeouts. Physical headphone latency and live translated audio were unverified in this run.
French and Spanish readers now keep the last translated caption visible and show only their selected language in history. Translated audio downloads have 25 seconds to finish. Gap warnings clear after a later clip finishes playing (`components/reader.tsx`, `components/channel.tsx`, `lib/player.ts`).
The mic warns after 30 seconds without captions and allows extra time when it detects sound. Normal stops allow up to eight seconds for buffered uploads. Ending the service stops capture immediately. Convex discards late clips after checking host authorization (`lib/live-mic.ts`, `convex/access.ts`, `convex/audio.ts`).
Live rooms request headphone playback on join. French and Spanish share completed turns and show the caption for the playing translation. Switching mid-clip restarts that turn in the new language. A browser may require a tap (`components/reader.tsx`, `components/channel.tsx`, `lib/player.ts`).
Server translations now allow 1,200 characters and speech synthesis has a 22-second timeout. Tests used simulated providers for expanded Spanish text and simulated playback for language switching and blocked autoplay. The tests did not reproduce the reported Spanish generation failure with live providers (`convex/providers.ts`, `tests/pipeline.test.ts`, `tests/player.test.ts`).
All 47 tests, typechecking, lint and the production build passed locally. Tests cover delayed recognition, upload recovery, out-of-order downloads, caption language and late uploads after shutdown (`tests/microphone.test.ts`, `tests/player.test.ts`, `tests/reader.test.ts`, `tests/pipeline.test.ts`). Repeated WebSocket reconnects and delays on long translations prompted further investigation. Continuous audio streaming was planned at this stage.

### 2026-12-23 - working tree

Experimental French and Spanish narration uses one AssemblyAI HTTP stream per translated turn and language. Convex publishes ordered WAV parts through realtime subscriptions and deletes them on expiry (`convex/providers.ts`, `lib/speech-stream.ts`, `convex/audio.ts`). The host requests a 960 ms maximum pause. The reader measures stage timings locally and can shorten quiet pauses when it falls behind (`lib/live-mic.ts`, `lib/player.ts`, `lib/catch-up.ts`).
Local Chromium with synthetic PCM and blob URLs scheduled the first audio at 57 ms. The simulated stream closed at 689 ms. Three parts finished once each. Separate tests checked early publication, interrupted streams, ordering and cleanup. All 54 tests, typechecking, lint and production build passed. Live provider latency, physical headphone playback and the effect on Scripture quotations had yet to be rehearsed on a device.
After reports of delayed narration, the default changed to a single shared 48 kbps MP3 per translated turn. The listener can fetch the next translation while waiting for the current file and preserves playback order (`convex/providers.ts`, `convex/audio.ts`, `lib/player.ts`).
Chromium with synthetic 4.5-second audio, 200 ms request overhead and 24,000 bytes/s throughput started MP3 at 1.371 s (27,360 bytes) and multipart WAV at 1.538 s (144,132 bytes). WAV playback then stalled for about three seconds between parts. This comparison excludes generation and cloud processing. All 55 tests, typechecking, lint and the production build passed. Real speech-to-headphone latency had yet to be measured.
Added optional LiveKit WebRTC for the English microphone. Convex checks room access before signing short-lived grants. The host reuses one capture and can return to WAV uploads after a relay failure. The fallback allows eight uploads in a burst at 65 per minute (`convex/livekit.ts`, `convex/audio.ts`, `lib/live-audio.ts`, `lib/live-mic.ts`).
Local tests verified signed grants, ended rooms, simulated upload bypass, fallback and burst limits. All 58 tests, typechecking, lint and the production build passed. This run used simulated transport and did not test headphones on physical devices.
Verified that the Convex Cloud development backend has the LiveKit settings and room functions. A read-only LiveKit Cloud request succeeded with the provider clock after a local clock mismatch. No media was transmitted. This read-only check could not measure playback or headphone latency.
The host now shows LiveKit setup, connection and fallback. English listeners see the audio source above playback. At 375 px, Chromium with simulated mic and LiveKit events verified these states and a newer French caption during earlier speech. An isolated local Convex room verified the unconfigured state, a sample caption and service ending (`components/publisher.tsx`, `components/channel.tsx`, `components/reader.tsx`).
The mic requests 640 ms maximum silence and earlier finals for continuous speech. Browser translation can overlap earlier sends. Convex shares the opening of a streamed MP3 and the listener continues from the same point in the complete file (`lib/live-mic.ts`, `convex/audio.ts`, `lib/speech-stream.ts`, `lib/player.ts`).
With simulated delivery and a synthetic tone, Chromium scheduled playback at 143 ms versus 667 ms for the complete MP3. The handoff at 1.416 s excluded a small difference at the end of the partial decode. See [test conditions](README.md#verification).
All 69 automated tests, typechecking, lint and the production build passed locally. This run did not measure LiveKit Cloud playback, translation delay, phrase boundaries or headphone timing.
Filtered common noise markers and translation replies asking for source text. Added overload recovery and limited recognition warnings to sustained audio. Playback warnings follow the spoken turn (`convex/providers.ts`, `convex/speech.ts`, `lib/live-mic.ts`, `components/channel.tsx`). All 73 tests, lint and production build passed locally with simulated providers. This run did not establish the cause of the earlier Spanish failure.
The host now shows translation failure categories and a browser translation option. A simulated persistent rate limit verified safe feedback without provider details (`convex/speech.ts`, `components/publisher.tsx`). All 74 tests, typechecking, lint and build passed locally. Recent cloud job timings showed fast completions but could not identify the live provider failure.
The host can repair the newest missing translation before its slot expires. Simulated tests verified authorization, unchanged caption order and single playback (`convex/rooms.ts`, `components/publisher.tsx`, `lib/player.ts`). All 76 tests, lint and production build passed. A development job failed after two attempts without a saved translation. The cause was unknown and this test did not cover live recovery.

### 2026-12-24 - browser setup and translation review

The host reported a French translation limit warning. The server maps Groq HTTP 429 to that warning. The exact quota remains unknown (`convex/speech.ts`, `components/channel.tsx`).
In a manual Chrome check, the host found French available and reported that Spanish finished installing. The existing host browser option requires both translators and can retry a missing translation (`lib/translation.ts`, `components/publisher.tsx`). Live caption recovery and translated audio had yet to be verified.
AssemblyAI handles transcription and narration separately. Direct speech-to-speech remains disabled (`convex/providers.ts`). Proposed church features include Scripture detection, church branding and biblical vocabulary support.

### 2026-12-24 - working tree

The live reader and demo detect Scripture locally from English captions through the displayed turn. Listeners can expand recent references in three languages. GetBible receives only the requested edition and chapter path without a referrer (`lib/scripture.ts`, `components/scripture.tsx`, `components/reader.tsx`). The church roadmap tracks completed work and remaining features (`TODO.md`).
All 80 tests, TypeScript, ESLint and both Next.js production builds passed after retrying builds outside the sandbox. Simulated captions covered split references, ranges, playback order and invalid citations (`tests/scripture.test.ts`).
At 375 px, Chromium retrieved seven verses per language from live GetBible using the prepared demo and recovered from a simulated network failure. Live microphone recognition and bilingual review were unverified in this run.
Hosts can set Bible defaults per language and pin, replace or clear a passage. Convex checks the active host and shares validated settings through the room subscription. Listeners can override defaults in browser storage (`convex/rooms.ts`, `components/scripture-settings.tsx`, `components/scripture.tsx`).
All 82 tests, typechecking, lint and production build passed. Simulated Convex tests verified host permissions, settings and pin removal. Chromium at 375 px loaded the demo range from live GetBible in nine editions and restored all three language preferences after reload. Shared controls still need a live multi-device rehearsal. Quotation matching without a citation remains exploratory.

The host now tries already installed browser packs per language before Groq in automatic mode. The French warning suggests English if translation remains limited. Scripture follows playback or English caption progress independently of translation. Spoken pairs and immediate verse follow-ups are supported. Convex keeps up to 64 earlier reference labels as captions expire from the 24-line window (`lib/translation.ts`, `lib/scripture.ts`, `convex/rooms.ts`).
The first local run passed 85 tests and the follow-up passed 86, both with TypeScript and ESLint. Simulations covered a French-only installed pack, split citation retention and consecutive verse references. Live microphone recognition, browser pack availability and Groq rate reduction were unverified in this run. Provider quotas still apply.

The Scripture roadmap in `TODO.md` prioritizes a Supermemory search prototype and AssemblyAI keyterm testing. Confidence thresholds, host review and live accuracy checks are planned. At this point Supermemory and Mastra were proposals. No runtime changes or new test results.

### 2026-12-24 - Scripture detection and delivery

Final English captions now drive deterministic Scripture detection, including lists, aliases and contextual follow-ups. Convex stores validated history and host edits. LiveKit sends reference data to listeners in all three languages (`lib/scripture.ts`, `convex/rooms.ts`, `lib/live-audio.ts`).
Local checks passed 194 tests, typechecking, lint and the production build after retrying outside the sandbox. Simulated AssemblyAI turns, Convex rooms and LiveKit delivery passed. The synthetic replay recorded seven hits, zero misses and zero false positives.
At 375 px Chromium displayed the complete demo passage from live GetBible in all seven enabled public-domain editions. README.md records source and license details. Live preaching accuracy and a multi-device LiveKit rehearsal were still open at this stage.

### 2026-12-24 - Caption-only backend compatibility

A read-only development function check showed an older room API. Host and listener browsers now replay available finalized captions when shared detection is absent. Updated rooms respect host dismissals (`lib/scripture.ts`, `convex/rooms.ts`).
All 195 tests, typechecking, lint and build passed. Chromium displayed the requested verse in English and French with live GetBible responses for both simulated room versions. No backend deployment or live microphone rehearsal was performed.

### 2026-12-24 - Convex type checking

Reproduced six backend compiler errors missed by the app check. Switched the shared API type import to a relative path and added the Convex configuration to the typecheck script (`lib/service.ts`, `package.json`).
Both local TypeScript checks, all 195 tests and lint passed. Backend sync and live microphone delivery were unverified in this run.

### 2026-12-24 - Service startup and network recovery

Start service checks both browser translation packs before opening the microphone and connecting AssemblyAI and LiveKit. Hosts see transcription status and Scripture warnings. Automatic retries stop on pause or a prolonged outage (`hooks/use-language-packs.ts`, `lib/live-mic.ts`, `components/publisher.tsx`, `lib/scripture.ts`).
All 200 tests, both TypeScript checks, lint and production build passed. The synthetic replay recorded seven hits without misses or false positives. Development settings reported speech and LiveKit enabled.
Chromium at 375 px used a fake microphone with simulated browser packs, Convex, speech and LiveKit. Installed, missing and unsupported packs, local translation, offline recovery and pause passed. Real downloads and multi-device recovery during live preaching were unverified in this run.

### 2026-12-25 - Join and reading layout

Centered service entry, simplified the shared header and host panels, and reduced caption panel height above Scripture (app/page.tsx, components/header.tsx, app/globals.css).
All 200 tests, both TypeScript checks and lint passed. Chromium showed no horizontal overflow on home, demo and host setup at 320, 375 and 1280 px. At 320 px the simulated sermon opened all seven verses from live GetBible in each language. Live microphone delivery and multi-device hosting were unverified in this run.

### 2026-12-25 - Service checks and study guides

Added a local microphone test and host readouts for active tabs by language, translation time and voice readiness. Browser and server translation apply optional host vocabulary before speech synthesis. Opt-in guides use sampled excerpts, host-selected teachings, private tab saves and text downloads (components/publisher.tsx, components/study.tsx, convex/rooms.ts, lib/glossary.ts).
All 207 tests, both TypeScript checks, lint and production builds with Webpack and Turbopack passed. The restricted compiler could not bind a port. The standard build succeeded outside the sandbox.
An isolated local Convex backend served a Chromium host and two listeners at phone widths. Counts, translated caption delivery, offline recovery, host-selected teaching delivery, private saves, guide download and demo completion passed. Microphone input and the translator were simulated. Real speech, language packs, physical phone playback and end-to-end timing were unverified in this run. No cloud deployment was made.

### 2026-12-25 - French interpreter pilot

Added opt-in French handoff with one-use invitations, a local microphone check, host approval and volunteer confirmation. Convex schedules assignment expiry and LiveKit removal. The player selects one microphone and discards old AI clips (convex/handoff.ts, convex/livekit.ts, lib/live-audio.ts, lib/player.ts).
All 218 tests, both TypeScript checks, lint and the production build passed. Local Convex accepted the functions. Simulated rooms, locally verified grants and mocked track events covered permissions, expiry and fallback. Chromium at 375 px checked fragment removal and invalid invite handling. Ten synthetic Web Audio cycles isolated the expected tone at checks 160 ms after switching.
Live volunteer audio, immediate server revocation, re-entry prevention, timing between samples and separate phones were unverified in this run. The pilot is for private rehearsals. Spanish remains on AI. No cloud deployment was made.

### 2026-12-25 - Discoverable handoff controls

The pilot dashboard showed the French handoff controls and allowed hosts to opt in during a service. Setup explains missing providers (components/interpreter-controls.tsx, convex/handoff.ts).
All 219 tests, both TypeScript checks and lint passed. Simulated rendering showed all four action states. Chromium at 375 px showed setup while connecting. The configured backend initially reported both providers enabled, then timed out. The new mutation was not verified on that backend during this run.

### 2026-12-25 - Solo interpreter rehearsal

Added a three-line private practice flow in app/demo/handoff/page.tsx. The sample pastor pauses for an optional local French recording. The volunteer can listen back and resume automatic narration without a service or invitation. This solo exercise did not test a live handoff with a second person.
Chromium at 320 px with simulated speech and microphone input verified language order, recording, playback, microphone release, return to narration and the fallback with no voices or microphone permission. All 219 tests, both TypeScript checks, lint and production build passed. Physical devices and live provider switching were unverified in this run.

### 2026-12-25 - Sermon companion and cross-sermon memory

Added local topic search and optional storage for 20 finished guides in components/companion.tsx and lib/companion.ts. The existing Convex room query supplies the service creation date for earlier excerpt comparisons. No extra provider requests. Matches depend on sampled captions, keyword overlap and a limited concept list.
All 222 tests, both TypeScript checks and lint passed locally. Tests covered simulated room dates, related terms, translation availability, older guide filtering, storage bounds and malformed data. Browser persistence across services and live matching quality were unverified in this run.

### 2026-12-25 - Connected study guides

Added a host opt-in for shared Supermemory retrieval and indexing. Convex schedules one search followed by one document submission on successful search, and shares dated results through the room. The companion uses the same results and current excerpts for Groq answers. Server budgets, bounded inputs and local answer reuse limit calls. Browser saves remain separate.
Convex code generation, both TypeScript checks, lint and all 224 tests passed. Simulated requests verified retrieval, indexing submission, answer limits, consent and HTTP 429 fallback. Live indexing, relevance, answer quality and browser behavior with a configured deployment were unverified in this run.

### 2026-12-25 - Connected guide setup and host controls

Removed interpreter controls and the practice and interpreter routes. Kept the backend in place. Host setup now identifies missing access configuration.
Verified on live Convex development that host access and connected guides are enabled. TypeScript, lint and 224 automated tests passed. Browser behavior and live Supermemory retrieval were unverified in this run.

### 2026-12-25 - Open service creation

Removed the shared host code from setup and Convex development. Per-room host keys still protect publishing and ending a service.
Created and ended an empty connected room on live development without a code. TypeScript, lint and 224 automated tests passed.
The empty room did not test Supermemory indexing or retrieval. At this stage hosts shared an archive. The later WorkOS changes separated private notes by account and public guides by church.

### 2026-12-25 - Recent sermons, notes and chapter previews

Hosts now see finished guides directly. Home links to recent guides in the tab and saved guides with browser-local notes. Chapter mentions preview up to three verses and explicit ranges stay intact.
Chromium at 390 px showed the Supermemory heading and Ask AI on an empty live development room and reopened it from recent services. A simulated saved guide retained notes after reload.
All 226 tests, both TypeScript checks and lint passed. Live indexing, related results and answer quality had yet to be tested across two services.

### 2026-12-26 - Independent audio recovery

Convex speech renewal preserves the current English session. The host shows recovery timing and buffers ten seconds of unsent speech. Listeners wait through brief offline periods and prefetch another translation after a stall.
All 233 tests, both TypeScript checks, lint and production builds with Turbopack and Webpack passed locally. Simulations covered 5, 10 and 20 seconds offline, a speech outage exceeding a minute, LiveKit continuity, stale session rejection and ordered listener recovery.
Live provider reconnections, actual audio gaps and two-phone latency were unverified in this run. The existing 30-minute room speech budget still applies.

### 2026-12-26 - Cloudflare Workers AI

Switched connected guide answers and optional typed translation from Groq to Workers AI with IBM Granite 4.0 H Micro. Live microphone translation still uses browser packs.
Convex code generation, 236 tests, both TypeScript checks, lint and the production build passed. Mocked requests covered default and overridden models, authorization and missing credentials.
Set the model in Convex development. A live settings query confirmed server translation was disabled at that point. The next entry covers the live checks after configuration.

### 2026-12-26 - Live Workers AI checks

Configured Convex development and confirmed server translation is enabled. Direct Cloudflare requests with synthetic text preserved a negation and verse number in French and Spanish. The initial Ask AI prompt incorrectly required an earlier source.
Numbered the excerpts and clarified that one source suffices. Live synthetic checks then passed for current-only, cross-service and unsupported questions. Synced the change to development. All 236 tests, both TypeScript checks and lint passed locally. End-to-end retrieval across two real services was unverified in this run.

### 2026-12-26 - Host translation choices

Added Automatic, Cloudflare AI and On-device AI for live and typed captions. Automatic preserves supplied translations and requests only missing languages. The host tab remembers the room choice.
All 246 tests, both TypeScript checks, lint and production build passed. Simulated provider calls verified single-language fallback. Chromium at 390 px created and ended an empty Convex development room and verified reload, switching and start availability with absent and simulated browser packs.
Real microphone translation through the new selector and bilingual quality review were unverified in this run.

### 2026-12-26 - Guest study tabs

Hosts now see an end notice. Guests get separate study, AI, earlier sermon, search and saved views as available. Earlier matches show titles only. Fixed reflection prompts and host selections remain. The guide omits automatic highlights and the live caption feed. Search still returns excerpts on request. This changes presentation only, with room data access unchanged.

All 246 automated tests passed. App TypeScript and lint on the changed components and host page passed. Browser layout and live provider behavior were not retested.

### 2026-12-26 - End-of-service controls

Removed the live reader card from ended services with or without a guide. The demo keeps its restart controls separately. All 246 automated tests, app TypeScript and reader lint passed. No browser or live audio test for this change.

### 2026-12-26 - Chat and guided reading

Ask AI keeps questions and replies together across guide tabs. Each request remains independent. The localized study starts with a host selection or recall exercise and expands into a full-page dialog for longer material.

All 246 automated tests, app TypeScript and lint on both components passed. An isolated Chromium check at 390 and 1200 px verified full-height reading, closing, two simulated replies, tab switching and page width. Live AI replies were not retested.

### 2026-12-26 - Scripture follow-ups and archive search

Ask AI now uses the previous exchange to resolve references and offers opt-in question searches against earlier sermons in the congregation namespace. Direct readings use validated GetBible text. Other questions can use retrieved passages as evidence.

All 247 tests passed, including simulated follow-up, verse selection and opt-in retrieval checks. Both TypeScript checks and lint on the changed files passed. Two public World English Bible chapters fetched live passed local verse validation. The full Convex, Supermemory and Workers AI flow was not tested live in this run.

### 2026-12-26 - Public library and cross-referenced studies

New services publish public Convex guides on end or expiry. The library keeps stable guide links after room cleanup. Removed guide switches and browser save, forget and clear controls. Legacy personal saves and notes stay local. Configured Supermemory search now runs on each question. Workers AI can write a five-part study in each supported language from sampled teaching, host selections and references. Local prompts remain available if generation fails. Connections show earlier guides by overlapping passages, shared topics and archive results. Scripture has individual passage buttons and short chapter previews.

All 251 tests, both TypeScript checks, lint and production build passed after fixing route type and passage matcher inference errors. Tests simulated providers and room expiry. Isolated Chromium checks with fixture data at 390 and 1200 px covered the redesigned home, library and reader, dialog controls, connections, three-verse chapter preview and simulated chat. Adjusted narrow-screen tabs after visual review. No live deployment or end-to-end provider verification. Public publishing remains open to any host. Generated study quality and live costs need review.

### 2026-12-26 - Navigation and sermon comparisons

Added fixed navigation, motion preferences, equal space for joining and hosting and a walkthrough of live listening and study. Connections now prioritize shared Scripture and show matching themes, earlier study teaching and practical application alongside the current guide. Existing Supermemory results can link to local public guides. No external crawling was added.

All 252 tests, both TypeScript checks, lint and production build passed. Isolated Chromium checks at 320, 390, 768 and 1200 px verified fixed positioning, landing actions, comparison panels and the reading flow with simulated service data. The fixtures did not test live Supermemory retrieval or the quality of generated comparisons.

### 2026-12-26 - Demo narration and waveform logo

The header and hero now share the waveform tile. Updated the favicon to match. Generated 105 AssemblyAI MP3s from the two public sample scripts in three languages. The demo plays static clips and falls back to browser speech on playback failures. Regeneration checks the script manifest and skips unchanged files.

All 256 tests, both TypeScript checks, lint and production build passed. Automated tests simulated audio failures and autoplay restrictions. FFmpeg decoded all 105 live-generated clips and the manifest check passed. Chromium on the local production server with browser speech disabled verified the logo, both demos, the three languages, pause, resume, automatic advancement and skipping. Full pronunciation review and physical phone testing were outside this check.

### 2026-12-26 - Live phone and laptop audio check

The builder reported that live audio worked, but playback from a nearby phone fed back into the laptop microphone. Repeat with headphones to confirm the loop stops. Latency and continuity across all three languages remain unmeasured in this run.

### 2026-12-26 - Service readiness and study tools

Recorded the builder’s Vercel URL. Moved Start above the host controls and added progress for room setup, AssemblyAI and LiveKit. Cloudflare handles automatic translation. Removed the host Scripture panel and made French the initial reader language. Added a headphone reminder, excerpts and practical study previews. Ask AI offers editable questions and prioritizes matching saved lines. Connections shows paired excerpts.

All 258 tests, lint, both TypeScript checks and the Webpack production build passed. Local Chromium fixtures at 320, 390 and 1200 px covered startup gating, LiveKit progress, default French, paired excerpts and simulated chat. Turbopack could not bind a local port. No deployment or live provider test for these changes. Check startup with physical devices and review answer quality on real services.

### 2026-12-27 - Speech buffering and host controls

The builder reported delayed transcription and a reconnect warning. The cause was not established in that session. The host now buffers brief upload stalls before reconnecting and requests earlier final captions for long phrases. A grey panel shows readiness checks, queue sizes and dropped audio. Hosts can hold one caption while publication continues.

All 260 tests, lint and both TypeScript checks passed. Simulated sockets verified ordered catch-up and recovery after sustained congestion. No deployment, visual check or live provider test for these changes. Check phrase boundaries and latency with fast speech on a real connection.

### 2026-12-27 - Related sermons and guide search

Added public guide links and expandable Supermemory excerpts for archive-only results. Convex returns dates with comparison links to distinguish repeated titles. Moved search into the guide and included written study text and English originals. Updated the Scripture panel heading.

All 261 tests, lint and both TypeScript checks passed locally. Fixtures covered guide dates and multilingual matching. No live archive or browser check. Search remains limited to retained material.

### 2026-12-27 - Full transcripts and linked study

New rooms retain every published caption and available translations. Added search across the library, linked context, an interactive topic map and comparisons backed by passages from different services. Older guides can index their existing excerpts. Convex Workflow reads the transcript in sections and preserves completed languages across retries. Supermemory receives numbered multilingual sections when enabled. Updated the host notice to explain public retention.

All 265 tests, lint, both TypeScript checks and the Webpack build passed. Local Convex accepted the schema and component. Chromium checked synthetic French search, refresh, concept navigation and links between two local guides, with width checks at 320, 390 and 1200 px. Simulated provider tests covered 155 captions, unsampled evidence, multilingual indexing, partial failures and cross-service citations. Live model quality, archive ingestion and provider costs had yet to be verified. No cloud deployment.

### 2026-12-27 - Related sermons in both directions

Convex checks older and newer guides when a reader opens a study. Related sermons shows linked titles, dates and shared themes or passages. Paired excerpts and archive-only results expand in Connections.

All 266 tests, lint and both TypeScript checks passed locally. Simulated guides verified links after later publication, matching across languages and distinct guides with identical dates and titles. Candidate and result limits still apply. No cloud deployment or live sermon check.

### 2026-12-27 - Shared faith collection

Recent seeds five attributed multilingual study adaptations once in Convex. Readers can hide the collection and its search results on this browser. Demo comparisons and Supermemory use separate material from recorded services. Removed the guide search, outdated transcript warning and extra labels beside related titles.

All 267 tests, lint and both TypeScript checks passed locally. Chromium at 390 px verified five cards, visibility after refresh, four links and paired study passages. Direct live Supermemory uploads and search returned all five adaptations. Automated tests simulated the scheduled provider calls. No cloud app deployment or live demo chat test. Account preferences await authentication.

### 2026-12-27 - Faith collection labels

Kept the Demo label on sample cards and removed it from study headings and search results. Renamed the visibility controls to Hide collection and Show collection. Targeted lint and both TypeScript checks passed. No browser check or deployment for this wording change.

### 2026-12-27 - Five Sundays with Obed

In the demo, Obed preaches a five-week series on faith shaped by Charles Spurgeon’s teaching. The sample services run from November 22 through December 20, 2026. The dates simulate a congregation returning each week. Each multilingual study uses contemporary illustrations and credits the original sermon. Existing links still work after the collection refreshes.

All 268 tests, lint and both TypeScript checks passed locally. Simulated migration covered bookmarks and search updates. Local Chromium verified the byline, date, source credit, hidden collection and four related links. A direct live Supermemory search retrieved all five revised studies in a separate namespace. No cloud app deployment or live chat check.

### 2026-12-27 - Corrected sample dates

The configured cloud library still served publication years. Ran the existing seed refresh and verified the five Sunday dates in the cloud library, guide details, related links and search. All five archive submissions reported acceptance.

Added a local fallback for bookmarks and queries opened before the refresh. All 268 tests, lint and both TypeScript checks passed. This local test used simulated old guides and did not include a deployment.

### 2026-12-27 - Guide source credits

Removed the attribution link from the guide header in all three languages. The README lists the five sources together. Targeted lint and a source text check passed. No browser check or deployment.

### 2026-12-27 - Unified Recent library and rehearsal

Combined sample and recorded guides in one date-sorted grid. The browser preference controls sample visibility in the library, search and recorded guide comparisons. Added an editable preaching script and a three-page printable version.

All 270 tests, both TypeScript checks and lint passed. Simulated captions produced four recognized references and five sample links. Tests covered mixed pagination and filtering. Local Chromium at 390 px verified one grid, hiding across reloads and revealing the samples. No live microphone test or cloud deployment for this change.

### 2026-12-27 - Multilingual demo controls

Both visibility labels follow the language selected in Recent. Local Chromium verified hiding and revealing the samples in all three languages and switching languages while hidden. Targeted lint and both TypeScript checks passed. The roadmap records the future move to the church dashboard. No deployment.

### 2026-12-27 - Loading indicators

Added library and guide placeholders and localized progress messages for search, pagination, transcripts and Scripture. All 270 tests, lint and both TypeScript checks passed. Local Chromium at 390 px with simulated network delay verified library, search, guide and transcript loading across three languages and reduced motion. No deployment or live Scripture provider check.

### 2026-12-27 - README and developer guide

Opened the README with the builder’s reason for creating AmenLingo. Kept the audio architecture diagram and moved setup, operating details and test history into linked guides. Checked local links and section anchors. Documentation only.

### 2026-12-27 - README links

Moved the video demo and live app links directly under the title. The live app returned HTTP 200. The original placeholder was later replaced with the [video demo](https://youtu.be/bBvg5xV-dH4).

### 2026-12-27 - Inline setup guides

Moved the three quick-start instructions into expandable README sections and removed the printable sermon link. Checked the section markup and local launcher command. This check did not cover rendering on GitHub.

### 2026-12-27 - Convex Cloud development

Removed the isolated backend launcher and custom Next.js build directory. Documented the local environment file and separate cloud provider settings. Existing local data was left in place. Next.js route generation, 270 tests, both TypeScript checks and lint passed. No cloud deployment or fresh-account setup test.

### 2026-12-27 - Multilingual sermon titles

Prepared sample titles in three languages and added shared title translation for new services. Convex saves translations on the room and guide, including when a guide publishes first. The original remains available for archive matching and missing translations.

All 273 tests, lint and both TypeScript checks passed. Chromium verified language switches in the sample reader, library, guide and related links. Provider tests used simulated responses. No deployment, automatic backfill of older custom titles or live title quality check.

### 2026-12-27 - Landing page audio preview

Added a short interactive preview using bundled AssemblyAI recordings in three languages. The preview follows the service controls on small screens. Local Chromium checks covered layouts from 320 to 1366 px, both themes, playback, switching languages mid-clip, pause, resume, replay and invalid join codes. All 273 tests, both TypeScript checks and lint passed. No deployment or live provider calls.

### 2026-12-27 - Virtual mixer check

Routed a bundled audio clip through an isolated PipeWire virtual mixer and recorded its output at 16 kHz mono. The source and recording both peaked at −4.1 dBFS. This local simulation covered audio routing only. Browser capture, live transcription and physical mixer hardware were outside this simulation.

### 2026-12-27 - AmenLingo homepage

Renamed the app and package to AmenLingo. Kept existing storage keys, Supermemory identifiers and service URLs for compatibility. Widened the homepage to 1,200 px, moved the study overview below the hero and removed the headline icon and homepage library links.

All 273 tests, lint and both TypeScript checks passed. Local Chromium checks verified the title, layout and Join shortcut at five widths from 320 to 1440 px. Library remains in the demo navigation. No deployment or live provider tests.

### 2026-12-27 - Hero service links

Replaced the hero sample link with underlined Host and Join links. Demo remains in the header. Local Chromium verified both underlines and the jump to the service code at five widths from 320 to 1440 px. Host opened the host page. Homepage lint passed. No deployment or live service test.

### 2026-12-27 - Host accounts and mixer documentation

Added a WorkOS host dashboard, cross-device resume and private service history with notes. Listener access and published guides stay public. Moved the browser demo preference to the dashboard. Documented mixer wiring and the PipeWire rehearsal in `docs/mixer.md` and tracked pending tests in `TODO.md`.

All 274 tests, both TypeScript checks, lint and the Webpack production build passed. Simulated Convex identities verified owner isolation and note retention after room expiry. Local Chromium at 360 px verified four signed-out host routes, public routes and intercepted AuthKit sign-in and registration redirects with a test client ID.

Turbopack could not bind a worker port. Convex provisioning stopped because an existing WorkOS team already uses the verified account. Live sign-in, two-account browser checks and backend sync were pending at this point. No production deployment or new audio tests.

### 2026-12-27 - WorkOS development connection

Connected the existing WorkOS test environment to Convex development, configured the localhost homepage and synced the development functions. Live anonymous queries for host services and private history were rejected. Chromium opened the real hosted sign-in and registration screens from localhost at 390 px.

The test user did not reach a password prompt. WorkOS rejected SDK password authentication under the organization’s allowed methods. Removed the temporary test users and left sign-in policy unchanged. This blocked testing the callback, dashboard, logout and private archive isolation in that session. No service was published and production was unchanged.

### 2026-12-27 - WorkOS issuer and dashboard loading

Live WorkOS discovery returned a different environment client ID from the application ID. Synced the published issuer and signing key URL to Convex development. Host operations also check the application claim. The dashboard now shows a skeleton with status messages for sign-in, connection, session verification, host access and service lookup.

All 275 tests, lint, both TypeScript checks and the Webpack build passed. Simulated identities covered missing and mismatched application claims. Chromium checked the isolated skeleton at 320, 390 and 1280 px with reduced motion on and off. This run used simulated identities. The builder later confirmed signed-in access. Production was unchanged.

### 2026-12-27 - Host navigation

Removed the divider below Overview and My archive. A local CSS check confirmed the menu retains its margin and padding without the border. No browser check for this change.

### 2026-12-27 - Dashboard headings

Your services and My archive now use the shared DM Sans heading style. A local CSS check confirmed that only the responsive font size is overridden. No browser check for this change.

### 2026-12-27 - Church onboarding

Added a one-field church profile per host account. New services retain the church name shown to listeners and on public guides even after the profile changes. Synced the schema and functions to Convex development.

All 276 tests, lint, both TypeScript checks and the Webpack build passed. Simulated accounts covered isolation, input validation and historical names. Chromium with simulated account data checked setup, blank input, editing and long names at 320, 390 and 1200 px. A live signed-in walkthrough was unverified in this run. No production deployment.

### 2026-12-27 - Archive loading

My archive now shows three placeholder cards while opening and one beneath existing services when fetching earlier entries. Status messages describe the current step.

Lint and both TypeScript checks passed. Chromium checked the isolated skeleton at 320, 390 and 1280 px, including reduced motion and the pagination placeholder. Live archive loading was not tested.

### 2026-12-27 - Host overview

Removed the provider status line from the dashboard. Dashboard lint passed and a source check confirmed the line remains on the new service form. No browser check for this change.

### 2026-12-27 - Public library languages

The public library opens in English with the language selector above its localized heading and description. Updated the empty state, demo labels and private saves text too.

Both TypeScript checks and library page lint passed. Chromium with simulated data verified all three languages, guide links and selector placement at 320, 390 and 1200 px. No live data check.

### 2026-12-27 - Church libraries, owner controls and PDFs

Replaced the global listing with church links and a signed-in library. Convex checks archive ownership before renaming or deleting, removes deleted guides from view and schedules transcript cleanup. Scoped searches, connections and Supermemory retrieval to each church. Synced development and ran the ownership-based backfill. Live guest requests for global listing, search and host archives were denied.

All 278 tests, both TypeScript checks, lint and the Webpack build passed. Simulated same-name churches verified isolation and mutation permissions. Chromium checked public and owner controls with simulated data at 320, 390 and 1200 px. The built app redirected signed-out library visitors and downloaded English, French and Spanish demo PDFs. Synthetic long guides produced three pages per language with selectable text.

No live sermon was deleted. This test used simulated accounts and did not exercise live retrieval. External provider copies and previous downloads are outside app deletion. Production was unchanged.

### 2026-12-27 - Church demo visibility

- Replaced the browser preference with a church setting on Overview. The original default was off. When enabled, labeled samples appear in the shared list, search and relevant connections. Only hosts see Library in the dashboard menu. The management page uses English and public church pages keep three languages.
- Local verification passed all 279 tests, type checking, lint and the webpack production build. Simulated Convex identities verified separate settings for two churches, fresh sessions, public reads and combined search. Chromium with simulated data checked one search field, languages and owner-only controls at 320, 390 and 1200 pixels.
- The local production build gated signed-out library access and downloaded PDFs in all three languages. Synced functions to Convex development. Live signed-in testing across devices was pending at this point. No production deployment or real church setting change.

### 2026-12-27 - Finishing translated speech after a service

- The host now stops capture, waits for final transcription and pending caption sends and reports send failures. Ending closes intake while accepted translation and speech jobs keep their existing time limits. Late text updates guide excerpts. Connected listeners can finish translated playback before the guide opens.
- Added a rose church icon to public libraries and documented the local environment, Convex, WorkOS issuer configuration and provider setup.
- Simulated eight rapid turns and ended with jobs still pending. Both languages produced ordered clips despite out-of-order completions. Checked final microphone callbacks and playback completion. Chromium with mocked data and audio verified three turns played through the final clip before the guide opened. Checked the icon at three widths.
- All 281 tests, type checks, lint and the local production build passed. Convex development synced. This run did not cover fast speech on two phones, fresh account setup or production rollout. Provider failures, expired clips and backlog beyond the live window can still cause gaps.

### 2026-12-27 - Real-time audio architecture

- Updated the README diagram and rationale for LiveKit microphone delivery, Convex subscriptions, fallback clips and translated playback. Added a timing check and recorded proposed recovery work in TODO.md.
- Checked the two historical commits, earlier synthetic stall measurements and current capture, channel and player code. Documentation only. No new transport benchmark or physical device rehearsal.

### 2026-12-27 - Recovering missed translated turns

- French and Spanish players now fetch missed turns and matching captions beyond the live window. Convex retains translated clips through the service and schedules cleanup after a configurable grace period. Temporary translation failures can retry once. Earlier attempts cannot overwrite the retry.
- Simulated 60 ordered turns with Web Audio doubles, a download interrupted by an outage, stale translation results and batched cleanup with Convex test timers. All 286 tests, type checks, lint and the local webpack production build passed.
- Playback position lasts only in the open player. No deployment, live provider run or two-phone rehearsal. Check comprehension and delay on real devices before changing playback speed.

### 2026-12-27 - Listening modes for translated speech

- Made Hear everything the default for French and Spanish AI voices. Follow live can skip queued turns when a ready turn is more than 30 seconds ahead and shows the skipped count. Both modes adjust speed on the listener’s device. Added README navigation and a comparison of the two choices.
- Simulated queue changes, multipart playback and the return to normal speed. A synthetic 200 Hz tone stayed within 2 Hz at three sample rates. Chromium with mocked subscriptions checked the controls at 320 pixels across French, Spanish and English. Verified 17 README section and file links.
- Set the simulated service clock before test setup to avoid moving the rate limiter’s clock backward. All 294 tests, type checks and lint passed. The local webpack build passed on retry after an intermittent TypeScript configuration parsing error.
- No deployment or live provider test. Real phone latency, speech quality and bilingual comprehension at up to 1.10× and 1.15× had yet to be rehearsed.

### 2026-12-27 - working tree

- Ran the Sentry browser SDK in Node with a mock transport endpoint. The microphone event included the host screen and issue category, with no room code or sermon text (`lib/report.ts`). This simulation did not check production configuration or live delivery.
- Measured the bundled MP3s with ffprobe. The longest language track totals 161 seconds for the default demo and 41 seconds for the short sample, rounded up. These totals exclude loading and interaction time (`app/demo/page.tsx`, `public/demo-audio/`).

### 2026-12-27 - Local Sentry configuration

- Next.js loaded the local browser DSN. With network requests mocked in Node, the Sentry SDK targeted the configured project and included the host and microphone tags without the test room code.
- This local check sent no live event. The builder later confirmed receipt of an event in Sentry.

### 2026-12-27 - 66687a3

- Added a short Build Break partner overview to the README. Study writing retries missing languages with numbered sections and records failure categories without sermon text. Owners can retry an incomplete study in Library (`convex/study.ts`, `convex/rooms.ts`, `components/sermon-actions.tsx`).
- Live workflow metadata showed two unsuccessful attempts after the transcript was read. The original cause was not logged. With synthetic input, live Workers AI returned malformed JSON on a short prompt and five numbered sections in each language on the alternative prompt.
- Simulated partial and total failures, recovery and owner checks. Chromium with mocked data verified retry and public visibility at 320 and 1200 pixels. All 296 tests, both type checks and lint passed. The local webpack build passed outside the sandbox after two TypeScript configuration parsing errors.
- Synced the backend to Convex development, which serves the public site. Used internal recovery on one failed guide. The live workflow saved English and Spanish first, then recovered French on retry. The public query returned five sections per language. Mobile Chromium showed all three studies on the existing live link without the warning.
- Added JSON Schema for five required study fields and validation before saving. Kept the numbered retry independent of schema support. Live Granite returned the requested fields with a synthetic prompt that omitted the field names. The actual study action with live Workers AI and isolated Convex test storage saved all five sections in English, French and Spanish on its first attempt. No test guide was published (`lib/study-writing.ts`, `convex/providers.ts`, `convex/study.ts`).
- Simulated unsupported schemas, malformed fields and truncated output. Fixed rejection of out-of-order numbered lines. All 301 tests, lint and both type checks passed. Synced the schema change to Convex development. The live translation request is unchanged.
- Convex production and the Vercel frontend were unchanged. The builder later confirmed the Library retry control was deployed on Vercel. Provider failures can still interrupt writing.

### 2026-12-27 - Two-phone playback and video demo

- The builder confirmed that the playback issue was fixed and tested on two phones, one hosting and one listening. This closes the two-phone check from the earlier simulated playback tests.
- Updated the [README](README.md) to link to the [AmenLingo video demo](https://youtu.be/bBvg5xV-dH4).

### 2026-12-27 - Builder confirmations

The builder confirmed all seven checks below. Earlier simulations and automated tests are recorded separately.

- [x] WorkOS sign-in, dashboard access, logout and private archive isolation between two accounts.
- [x] Live Supermemory indexing and retrieval across two services.
- [x] Receipt of a live error event in the Sentry dashboard.
- [x] Deployment of the **Retry study** button in the host Library on Vercel.
- [x] Audio latency measurements and bilingual listener feedback at different playback speeds.
- [x] Audio testing with a physical church mixer.
- [x] LiveKit audio failover and recovery on separate devices.

### 2026-12-27 - README feature tour

- Added a [feature tour](README.md#features) for listeners, hosts and study groups before Quick navigation. It explains the listening modes, Scripture reader, host controls, library search, cited answers and PDF sharing.
- Checked the descriptions against the app screens and service guide. Rendered the Markdown locally and verified all 17 navigation targets, the four study examples and the placement of the feature and partner sections. Documentation only.

### 2026-12-27 - Demo sermons on by default

- New churches start with five labeled demo sermons. Churches without a saved setting also see them. The Overview switch still hides demos from both libraries, search and Connections. Saved choices are preserved (`convex/access.ts`, `convex/rooms.ts`, `convex/study.ts`).
- Simulated onboarding, shared samples across churches, opt-out after a rename, re-enabling demos and missing church links. All 302 tests, both TypeScript checks and lint passed. Updated the README and service guide and checked all 16 current navigation targets.
- Synced Convex development. A read-only check confirmed five shared samples and an existing opt-out after the sync. No live account was created or changed.
