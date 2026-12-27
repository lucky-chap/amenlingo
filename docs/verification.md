# SermonBridge verification

[Project overview](../README.md) · [Service and developer guide](guide.md)

On 2026-12-27 local Chromium with delayed data verified French library placeholders, Spanish search, English guide and transcript loading, and reduced motion at 390 px.

On 2026-12-27 all 270 tests, lint and both TypeScript checks passed. A simulated service using the preaching script detected four references and linked all five samples. Tests verified mixed pagination and filtering. Local Chromium at 390 px verified one grid, hiding across reloads and restoring the sample cards. Live microphone accuracy remains unverified.

On 2026-12-27 the existing seed mutation refreshed the configured cloud library. All five demo guides, related links and search results returned 2026 dates. Local tests also covered opening a bookmark before the seed refresh completes.

On 2026-12-27 all 268 tests, lint and both TypeScript checks passed for the updated series. A simulated migration verified existing guide IDs and refreshed search results. Local Chromium verified the new byline, dates and attribution. A direct live Supermemory search returned all five revised studies.

On 2026-12-27 all 267 tests, both TypeScript checks and lint passed. Local Chromium at 390 px verified five demo cards, hiding across refreshes and four linked comparisons. A direct live Supermemory search retrieved all five adaptations. Scheduled indexing used a simulated provider. Live Ask AI remains unverified for this collection.

On 2026-12-27 all 266 tests, lint and both TypeScript checks passed locally after adding bidirectional matching. Simulated guides covered later publication and duplicate dates and titles.

On 2026-12-27 all 265 tests, lint, both TypeScript checks and the Webpack production build passed. Local Convex and Chromium with synthetic captions verified French search, passage refresh, concept navigation and cross-guide links at widths of 320, 390 and 1200 px. Long-service writing and indexing used simulated providers. Speech congestion and recovery were simulated. Live timing remains unverified.

On 2026-12-26 all 258 tests, both TypeScript checks, lint and the Webpack production build passed. Chromium fixture checks covered host readiness, LiveKit connection feedback, French listener selection, paired excerpts and suggested questions at 320, 390 and 1200 px. These checks simulated providers. A local port restriction blocked the default Turbopack build.

On 2026-12-26 the builder reported working live audio with a phone and laptop. The laptop microphone picked up nearby phone playback, causing a loop. If this happens, mute the phone speaker immediately, then use headphones or captions only.

On 2026-12-26 all 256 tests, both TypeScript checks, lint and production build passed. All 105 demo files passed the manifest check and FFmpeg decoding. Chromium played both demos with browser speech disabled and verified language switching and playback controls.

On 2026-12-26 all 252 tests, both TypeScript checks, lint and the production build passed. Isolated Chromium checks with simulated service data covered the fixed header, home actions and guide comparisons at 320, 390, 768 and 1200 px.

On 2026-12-26 all 251 automated tests, both TypeScript checks, lint and production build passed for the public library. Chromium checked 390 and 1200 px layouts with fixture data. Live multilingual writing and automatic archive search remain unverified.

On 2026-12-26 all 246 tests, both TypeScript checks, lint and production build passed. Chromium verified the translation selector and microphone button availability in an empty development room with simulated browser capabilities. A real microphone run through the selector remains outstanding.

On 2026-12-26 all 236 automated tests, both TypeScript checks, lint and the production build passed after switching to Workers AI. Automated tests simulated provider responses. Separate live Workers AI requests with synthetic text checked French and Spanish translation and three question types after a prompt fix. The full two-service Supermemory flow still needs verification.

On 2026-12-26 all 233 tests, both TypeScript checks, lint and Webpack and Turbopack production builds passed locally. Simulated interruptions covered host buffering, continued English audio, listener resumption and prefetching. Live recovery and phone latency still need the [two-phone rehearsal](guide.md#rehearsal-on-two-phones).

```sh
npm test
npm run typecheck
npm run lint
npm run build
```

On 2026-12-25, a connected room was created and ended without a host code on Convex development. All 224 automated tests, TypeScript and lint passed. The empty room did not exercise live Supermemory indexing or retrieval. The interpreter UI has since been removed from the app.

On 2026-12-25 the French pilot passed 218 automated tests, both TypeScript checks, lint and the production build. Chromium verified invalid invite handling and ten synthetic audio switches. No live interpreter was connected.

Earlier on 2026-12-25, 207 tests, lint, both TypeScript checks and production builds with Webpack and Turbopack passed. A local Convex backend and three isolated Chromium sessions verified listener counts, glossary substitution, reconnection, host teaching selection, private saves, download and the demo guide. The microphone input and browser translator were simulated. Real phone audio and live translation quality remain unverified.

Earlier on 2026-12-25, Chromium checks of home, demo and host setup passed at 320, 375 and 1280 px without horizontal overflow. At 320 px the demo opened seven verses from live GetBible in each language. All 200 tests, both TypeScript checks and lint passed.

Previously, all 200 tests, typechecking, lint and the production build passed locally. `npm run typecheck` now checks both the app and Convex TypeScript configurations. The synthetic replay produced seven hits with no misses or false positives. Chromium at 375 px showed the complete seven-verse demo passage from live GetBible in every enabled edition. The Scripture suite includes synthetic transcript replay, a mocked LiveKit data connection and simulated Convex rooms. A live GetBible check returned the expected chapter metadata and verse in all seven enabled editions. In an earlier check on 2026-12-24 all 82 tests, TypeScript, ESLint and the Turbopack production build passed. At 375 px, Chromium displayed all seven verses from the demo passage in all nine editions using live GetBible responses and restored each language preference after reload. The earlier three-edition check also verified retry after a simulated failure. Live microphone detection remains unverified.

On 2026-12-23 all 76 tests, TypeScript, ESLint and the Next.js production build passed locally. Chromium at 375 px width with simulated voice events verified automatic narration, completion-driven captions, pause and resume, switching languages and sermons, manual advance, restart, and recovery from blocked autoplay. Device voice availability and audible timing still need a listening test. A separate Chromium host and listener used the existing local Convex preview to check room creation, a sample caption in French and end-of-service delivery. Its provider flags were off.

**Streaming MP3 simulation.** Chromium received a synthetic 4.5-second tone with its opening supplied at 140 ms and the full file at 661 ms. Web Audio scheduled the opening at 143 ms and continued from 1.416 s in the full decode. The same player waiting for the full file scheduled playback at 667 ms. These are local scheduling measurements with simulated delivery. They exclude real speech, provider and network latency, and headphone output.

**LiveKit checks.** At 375 px, Chromium with a fake mic and simulated LiveKit verified the host connecting, publishing and falling back, the English source label and a new French caption arriving during earlier playback. The local Convex preview separately verified the unconfigured state, sample caption delivery and room ending. Tests used local signing keys and the SDK verifier to check host and listener permissions, session state and service ending. A simulated mic verified upload bypass and fallback. The WAV fallback permits a burst of eight uploads at the existing sustained limit of 65 per minute. A read-only LiveKit Cloud credential check succeeded using provider time. A live LiveKit room, mobile playback and real network failover remain unverified.

**Delivery comparison.** Chromium played the same 4.5-second synthetic tone from already generated files with 200 ms request overhead and 24,000 bytes/s shared throughput. The MP3 was 27,360 bytes and started at 1.371 s. The three WAV files totaled 144,132 bytes. Playback started at 1.538 s, then waited about 3 seconds between the first and second parts. These timings exclude speech recognition, translation, synthesis, cloud storage writes and headphone hardware.

**Experimental streamed playback check.** Local Chromium used synthetic PCM and browser blob URLs. Web Audio scheduled the first part 57 ms into the fixture, before the simulated provider finished at 689 ms. The 1 s, 3 s and 0.5 s parts each finished once. A separate Convex test verified early publication, duplicate prevention and cleanup. Live streaming latency through AssemblyAI and Convex Cloud remains unmeasured.

**Earlier Convex Cloud development check.** Two isolated Chromium sessions on one machine used a synthetic microphone and real cloud storage. Convex obtained a real AssemblyAI token. The transcription socket was intercepted before sending audio. With host acknowledgments held for 4.4 seconds starting at clip three, the final run sent all 13 clips in order and the English listener scheduled all 13 without a gap or host warning. From the first sample of each clip to its scheduled Web Audio start, delay grew from **5.97 s** on the first clip to **16.29 s** on the last. An earlier run with overlapping downloads had six download timeouts. Slow connections can still fall behind or lose clips. Use **Back to live** to skip the backlog. These timings exclude physical headphone output and say nothing about live translation speed.

A separate timed Chromium rehearsal used a looping synthetic English phrase, one host, three isolated listener contexts at 375 px width, simulated AssemblyAI/Groq responses, a test WebSocket bridge and in-memory `convex-test` storage. The browser ran the real worklet, WAV decoding and Web Audio scheduling. The run sent 1,285 frames (128.5 seconds), deliberately disconnected STT once, repeated every final, changed languages, paused and jumped to live. It published 25 distinct captions, generated 50 simulated translations and 50 simulated voices, and scheduled 129 English chunks.

| First event after the test socket received the first 100 ms frame | English | French | Spanish |
| --- | ---: | ---: | ---: |
| Caption visible in the selected language | 5.031 s | 5.073 s | 5.069 s |
| Audio scheduled to start | 0.985 s | 5.152 s | 5.150 s |

The fixture emitted its first final at 4.916 s. Its fixed five-second turn cadence accounts for most of the translated delay. Audio timing was taken at the Web Audio scheduling boundary. **Real speech-to-caption and speech-to-headphone latency remain unmeasured.** No physical microphone, two-device listening test, live provider call, bilingual review or Sentry delivery was available for this run.

For a live check, use a consenting speaker and two independent phones with headphones on a shared HTTPS site. Record a synchronized time reference for each phrase onset, its first final caption and the matching headphone output. Run 2–5 minutes, rotate through all three languages and compare multiple phrases. Cover late join, a network interruption, permission denial, pause, language changes and return to live. Check names, negations and quoted verses with bilingual listeners. Verify room ending blocks publication and expired files stop resolving. Record device, network and timing observations in [the Build Break log](../hackathon.md).
