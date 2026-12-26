# SermonBridge V2

A pastor speaks English into one microphone. Congregants scan the room QR code, follow a link or enter a six-character code. They can read live captions, adjust the text size and listen through headphones in English, French or Spanish. No listener account is required.

English uses LiveKit WebRTC when configured and short Convex WAV clips otherwise. French and Spanish play shared AI voices. **Browser voice (fallback)** uses the listener’s own speech engine. Choose **Try a sample sermon** on the home page to open `/demo`. **Faith in the Middle of the Storm** follows Mark 4:35–41 in 28 captions. Narration starts automatically and each caption stays on screen until the browser voice finishes it. **Pause** holds both voice and text. Switching languages reads the current caption in the selected language. **Mute** switches to timed reading. If autoplay is blocked, tap **Listen** or choose **Read without audio**. Choose **Try “Love your neighbor”** for the shorter seven-caption sample. Neither demo requires a room, microphone or API key.

## Service preparation and study guides

When creating a room, optionally add a **Translation glossary**. Enter one row per term, for example `Holy Spirit | Saint-Esprit | Espíritu Santo`. A service accepts up to 30 rows. Longest whole terms match first, ignoring case. Automatic browser and Groq translation preserve terms using temporary markers. A missing or duplicated marker causes that translation to fail. Human translations and prepared sample lines take priority. Check inflections, names and meaning with bilingual reviewers. The host glossary expires with the service.

Enable **Create a study guide** with consent. Convex keeps a chronological sample of up to 16 captions and up to five additional host selections. Under **Last sent**, choose **Add to key teachings** to select a teaching. Expand the list to remove selections. Listeners can save captions privately in the current tab until reload or departure. At service end, the listener view ranks sampled captions by recurring English words, displays up to five excerpts in the selected language, and adds host selections and two fixed reflection prompts. Missing translations for selected teachings or saves fall back to English. Highlights can miss important context. Review before distributing.

The **Sermon companion** searches the finished guide in the selected language. Type a question or topic to find up to three numbered excerpts. It uses keywords and a small multilingual list of related concepts. It can miss paraphrases or suggest unrelated passages.

Choose **Remember this guide** to keep the title, room creation date, sampled captions and host selections in all available languages on this browser. Saving a 21st guide evicts the earliest save. **Open saved guides** compares English excerpts with up to 20 saved guides and shows up to three older matches with dates and paired excerpts. Pairs fall back to English if either translation is missing. Use **Forget** or **Clear all guides** to remove copies. Anyone using this browser profile can read them after room expiry. Avoid shared devices. Open **Recent sermons & notes** from Home to read saved guides, write notes or paste an AI answer. Notes stay in this browser and are deleted with the guide. Saved connected guides include a room link usable until expiry. The demo supports search only. Local matching and browser saves add no provider requests.

Finished guides open directly for hosts and listeners. **Recent sermons & notes** lists up to 20 finished guides opened in this tab until each room expires six hours after creation. Rejoin an older unexpired room with its code. Only connected guides show **Earlier sermons · Supermemory** and support **Ask AI** when Groq is configured. AI answers are temporary.

### Connected study guides

Anyone can create a service and use configured providers. Connected guides share one archive across all hosts. Use test content until sign-in and per-account archives are available.

For a single congregation, set the Convex variables below and choose **Create a connected study guide** with consent. It includes the usual study guide. At service end Convex searches [Supermemory](https://api.supermemory.ai/reference) for related English passages, shares up to three earlier results with everyone in the room, then submits the current title, date and up to 3,000 characters of selected English excerpts for indexing. Acceptance does not guarantee completed indexing. An unsuccessful search skips indexing. Use a dedicated namespace per congregation and deployment. Anyone with a room link can read returned passages. Supermemory copies survive room expiry and must be managed separately in Supermemory. Browser deletion only clears local copies.

**Ask AI** sends the submitted question, selected current excerpts and earlier results to Groq. Questions can be up to 160 characters. Responses are limited to 220 tokens. Verify citations against the excerpts. Repeated questions reuse successful answers while the same guide and language remain open. Local search stays available on failure. Convex token buckets refill at 12 connected services per hour (burst 3), 12 questions per room per hour (burst 3) and 40 questions per deployment per hour (burst 5). These controls cannot guarantee available provider credits, especially when Groq also handles translations.

**Download guide** exports plain text including personal saves. **Copy service link** shares access to the room including the public guide and recent captions until six hours from creation. Personal saves stay out of the link. The demo includes a guide after the final caption.

**Test microphone locally** measures three seconds of input without transmitting it. Check for low input or clipping before starting. The host sees approximate active tabs per language, refreshed every ten seconds. Each tab sends a random identifier and language on join, on language changes and every 25 seconds. Counts cover the last minute, capped at 500 recent tabs. Background throttling and rate limits can affect counts. Convex prunes stale records during subsequent heartbeats and deletes remaining records at room expiry.

The host sees the most recent local translation duration and available server translation and voice readiness times. Server timings depend on clock alignment and exclude listener buffering and physical playback. Sync the updated Convex backend and frontend together to enable these features.

## Scripture reader

The reader displays one edition at a time. Reference history expires with the room. There is no saved post-service Scripture map.

In the storm demo, advance to caption four. The current passage opens automatically. Previous references remain expandable. A listener’s Bible choice is stored separately for each language when local storage is available. Select **Service default** to follow the host again.

In **Live captions → Scripture and Bible versions**, use **Service history** to add a reference, select and correct an entry or dismiss it. A pin stays first until cleared. Enter a full English book name or abbreviation followed by a chapter, verse or same-chapter range such as `Mark 4:35-41`. The host sees the latest reference in the Scripture panel. If the backend lacks a Scripture revision, host and listener browsers detect references from the available finalized English captions. This compatibility mode has limited history and no shared controls. Deploy the updated Convex schema and functions with the client for full functionality.

### Detection and delivery

Convex runs the deterministic parser on finalized English captions. The demo uses the same grammar through the displayed turn. Detection uses no AI service. AssemblyAI transcription and sermon translation are separate. The parser checks all 66 books against KJV chapter and verse limits in `lib/books.json`. Extend the catalog by appending localized names and counts in provider book order and aliases in `lib/book-aliases.ts`. Check provider numbering before enabling additional books.

Spoken pairs, explicit chapters, numbered books, same-chapter ranges and lists are supported. Short aliases and selected transcription variants need explicit citation syntax. Follow-ups such as “the next verse” use nearby context. Intervening unrelated speech clears it. Drafts stay on the host. Unfinished references can span turns. A trailing chapter or round spoken number can settle after 1.8 seconds without another final. Longer pauses, mistranscribed valid numbers and unusual phrasing can cause errors. Cross-chapter ranges and unnamed quotations are outside the detector. See [ROADMAP.md](ROADMAP.md).

With a live microphone the host sends reliable reference packets on LiveKit topic `scripture.v1`. Listeners join for data even when listening to a translated voice or using captions only. This consumes participant minutes. English playback selects the pastor microphone. The optional French pilot selects the assigned interpreter microphone. Convex provides playback-aware history, late joins, operator edits and fallback when LiveKit is absent. The newest occurrence of each reference is retained. A room holds up to 4,096 distinct references.

### Bible sources and rights

The source for every row is GetBible v2. The license column follows the [GetBible translation catalog](https://api.getbible.net/v2/translations.json) field `distribution_license`, checked 2026-12-24. Links open the full edition JSON. Defaults are bold.

| Language | Edition and source | License |
| --- | --- | --- |
| English | [**World English Bible**](https://api.getbible.net/v2/web.json) | Public domain |
| English | [American Standard Version](https://api.getbible.net/v2/asv.json) | Public domain |
| English | [Young’s Literal Translation](https://api.getbible.net/v2/ylt.json) | Public domain |
| French | [**Darby**](https://api.getbible.net/v2/darby.json) | Public domain |
| French | [Martin 1744](https://api.getbible.net/v2/martin.json) | Public domain |
| Spanish | [**Reina-Valera 1865, spelling updated (SSE)**](https://api.getbible.net/v2/sse.json) | Public domain |
| Spanish | [Reina-Valera (rv1858)](https://api.getbible.net/v2/rv1858.json) | Public domain |

For SSE the catalog title says 1569 but the distribution notes identify the 1865 revision with spelling updated in 2018. The rv1858 description says 1909, so the selector uses its module ID. The previous KJV module lists GPL and [UK rights apply to the KJV](https://assets.cambridge.org/97805211/63347/copyright/9780521163347_copyright_info.pdf). Louis Segond 1910 and the valera module list distribution permission specific to CrossWire. The reader excludes those three modules. Older preferences fall back to an enabled edition.

Chapter-only references preview up to three verses with a localized note when more verses exist. Explicit ranges display in full. Opening a passage requests the chapter directly from GetBible. This happens automatically for the current card. GetBible receives the listener’s IP address and edition, book and chapter path. Requests omit credentials, referrer, captions and room code. The reader checks edition, book, chapter, numbering and requested text. On failure it keeps the reference and offers retry. It never substitutes generated or machine-translated Scripture.

### Transcript replay

Run `npm run replay` for the synthetic fixture or `TRANSCRIPT=/path/to/turns.json npm run replay` for a local annotated recording. Use one stream per file and the JSON array format in `tests/transcript.json`. Include AssemblyAI turn order, final flag and transcript. Add `expected` canonical English labels in mention order on each turn that should emit references. Missing expectations mean no hits expected. Set `pauseMs` after a final to model a delay. The harness reports hits, misses and false positives and fails on discrepancies. Keep real transcripts outside version control.

## Development with Convex Cloud

Use Node.js 22.12 or newer and Bun for the checked-in lockfile.

```sh
bun install --frozen-lockfile
npm run dev
```

For an existing Convex Cloud project, point `NEXT_PUBLIC_CONVEX_URL` at the development backend that serves this app. Open the printed Next.js address and choose **Host a service**. Check for **Convex Cloud · Mic enabled · Groq translation enabled**. These indicators reflect key presence. A working token and live translation still depend on each provider accepting requests. Keep your existing host tab open when refreshing.

### Optional local backend

Run `npm run dev:local` for a separate local backend. It has its own rooms and provider settings. Open the **Next.js** address printed by the launcher. The first run downloads the local Convex backend and dashboard. The launcher isolates its settings and data in `.convex/standalone/`, leaves the root `.env.local` alone and watches the same `convex/` sources. Use other tabs on this computer for local listeners. Phones need a reachable frontend and backend. Microphone capture needs HTTPS or localhost.

### Configuration

| Name | Where | Purpose |
| --- | --- | --- |
| `NEXT_PUBLIC_CONVEX_URL` | Next.js build | Convex client URL for live rooms. The local launcher supplies it. |
| `ASSEMBLYAI_API_KEY` | Convex only | Enables streaming transcription, original audio during that stream, and French and Spanish TTS. |
| `LIVEKIT_URL`, `LIVEKIT_API_KEY`, `LIVEKIT_API_SECRET` | Convex only, optional | LiveKit project WebSocket URL (`wss://`) and server credentials. All three enable WebRTC for English. |
| `TTS_DELIVERY` | Convex only, optional | Leave unset for streamed MP3. Use `buffered` to wait for the full MP3, or `multipart` to test streamed WAV delivery. |
| `SUPERMEMORY_API_KEY` | Convex only | Enables connected guides with a dedicated namespace. |
| `SERMON_NAMESPACE` | Convex only | Dedicated Supermemory namespace of 3–64 letters, digits, underscores or hyphens. |
| `GROQ_API_KEY` | Convex only, optional | Enables connected guide answers and opt-in server translation of typed captions when browser packs are unavailable. Live microphone captions use browser translation. |
| `GROQ_MODEL` | Convex only, optional | Translation model ID. Defaults to `llama-3.3-70b-versatile`. |
| `NEXT_PUBLIC_SENTRY_DSN` | Next.js build, optional | Enables sanitized browser issue reports. |
| `CONVEX_DEPLOYMENT` | Convex CLI | Selects the project for development tooling. The local launcher isolates this selection. |

Set provider values in **Deployment Settings → Environment Variables** in the dashboard of the intended Convex backend. For local use select the dashboard printed by the local launcher. Secrets in Next.js `.env.local` alone do not configure Convex. Never give a provider key a `NEXT_PUBLIC_` prefix. Use separate development and production secrets.

### Optional English WebRTC

Create a LiveKit Cloud project and set the three LiveKit variables on the intended Convex backend. Keep the API secret out of Next.js and browser code. The host needs AssemblyAI configured as usual. Pause and start the service again after configuration. The host publishes a clone of the existing audio track. While LiveKit is active the app skips English WAV uploads. The host shows **LiveKit enabled** when the backend has the WebSocket URL and both credentials.

After **Start service**, look just below the microphone controls. **Connecting to LiveKit…** changes to **Original microphone · LiveKit** when the host publishes successfully. Choose **Open listener view → English**. The same source appears above the listener’s playback buttons. Tap **Headphones** if autoplay is blocked. **Original microphone · Short clips** means the host is using WAV uploads. If the host shows **LiveKit off**, check the selected Convex backend and its three variables. The sample and typed captions have no live mic.

Pause and captions-only mode stop audio subscriptions. French and Spanish normally use shared files.

Convex grants microphone and reference data publishing to the current host and subscription only to listeners. Join tokens expire within 60 seconds. The app also closes connections against the speech session deadline. If host setup fails or disconnects, English falls back to WAV clips. Speech during setup or handover can be missed. The host retries LiveKit after 5, 10, 15 seconds and so on, capped at 30 seconds. Connected listeners retry after 2, 4, 8 seconds and so on, capped at 30 seconds, or can tap **Retry**. LiveKit receives original audio and canonical Scripture announcements when enabled. Check [LiveKit quotas](https://docs.livekit.io/deploy/admin/quotas-and-limits/) before sharing a room. Each connected participant consumes minutes.

### Run a service

1. Choose **Host a service** and enter a name. Keep the host tab open. Its private key stays in tab session storage. Reloading retains it, closing the tab can lose it.
2. Share the QR code, link or code. Get the speaker’s consent to transmit speech, captions and audio. Encourage headphones to avoid feedback.
3. The host checks the browser’s English-to-French and English-to-Spanish translators. Installed packs open automatically. Choose **Download language packs** if prompted. Both packs must be ready before starting. A browser without translation support can still send typed or sample captions. When packs are unavailable and Groq is configured, the host can opt into Groq for typed captions. Manual translations take priority.
4. Choose **Start service** and grant microphone access. Wait for **Transcription · Live** and check the English audio source. LiveKit is preferred and short clips are the fallback. The browser translates finalized captions locally and the backend prepares shared voices. **Pause service** releases the microphone and keeps the room open. Wait for the last caption before ending.
5. Live rooms try to start headphones automatically. If the browser blocks autoplay, tap a language or **Headphones**. **Pause** holds playback, **Back to live** skips the backlog and **Captions only** stops shared audio. During French or Spanish playback, the large text follows the spoken turn. A newer translation appears immediately above it if the audio falls behind. Switching between them starts the same unfinished turn from its beginning in the new language. Completed turns are skipped. If the translation is pending, the reader waits for it. Their caption history also shows only the selected language. A gap or failed clip displays a warning. Browser voice is an explicit fallback that needs a matching installed voice.
6. **End service → End for everyone** blocks new publications and stops the host mic. The final captions remain readable until the six-hour room expiry.

### Connection and Scripture feedback

Invalid references show the chapter or verse limits on the host, and incomplete references show a waiting message. Only validated references appear on listener cards.

## Audio architecture and recovery

```mermaid
flowchart TD
  Mic[Host microphone] --> Track[Cloned audio track]
  Track --> LK[LiveKit WebRTC]
  LK --> EN[English listener]
  Mic --> PCM[AudioWorklet, 100 ms PCM frames]
  PCM -->|While LiveKit is unavailable| WAV[Convex WAV clips]
  WAV --> EN
  PCM --> Buffer[Up to 10 seconds of unsent frames]
  Buffer --> STT[AssemblyAI streaming transcription]
  STT -->|Final turns| Host[Host translation and publication queue]
  Host --> Room[Convex room and translated segments]
  Room --> Captions[Reader captions and Scripture]
  Room --> Voice[AssemblyAI speech synthesis]
  Voice --> Files[Shared French and Spanish audio in Convex]
  Files --> Player[Listener Web Audio queue]
```

The microphone starts distributing frames after the first AssemblyAI **Begin**. In [live-mic.ts](lib/live-mic.ts), one capture owns the English track, fallback clip counter and upload queue. A transcription reconnect replaces just the speech socket. Deploy the updated [Convex token action](convex/speech.ts) before the new client. It accepts the current stream ID for renewal, checks the host and remaining budget, and rejects stale sessions. Starting another mic still takes over the room.

| Interruption | Expected behavior |
| --- | --- |
| Convex socket drops | Healthy speech and LiveKit continue. Ten pending captions fit in the host queue. Further captions are skipped with a visible count until space opens. |
| Speech socket drops | Retry after 1, 2, 4, 8 seconds and then every 15 seconds, subject to provider limits and the room deadline. During recovery the host keeps up to 100 unsent frames in memory. Older frames fall out first. |
| Speech resumes | Each new 100 ms tick sends up to two frames in order until caught up. Previously sent frames are never replayed. An unfinished phrase already sent to the old socket can be lost. |
| Host browser reports offline | Wait for the online event. After a minute offline the mic shuts down. Reconnecting cannot extend the 30-minute room budget. |
| LiveKit publisher fails | English switches to clips during retries. A listener losing only their LiveKit connection retries independently. Host clips are unavailable while the publisher remains live. |
| Listener goes offline | New clip downloads wait for connectivity within their existing timeout. Queued turns keep their order. After a download stall, [the player](lib/player.ts) allows a third item for 30 seconds and still schedules at most two sources. |

Open **Audio diagnostics** under the host microphone. Compare Convex connectivity, English delivery and transcription status. The panel shows the last speech socket close code, interruption count, recovery duration, approximate first-word-to-final time and sampled buffer occupancy and overflow. These measurements stay in the tab. They exclude transcripts, tokens and provider error text. Recovery time ends at **Begin**. Catch-up takes additional time. Use [listener timing](#check-narration-delay) to measure translated playback separately.

### Rehearsal on two phones

1. Start with a real host mic. Listen to English on one phone and French or Spanish on the other. Use headphones and read numbered test phrases.
2. Interrupt just transcription and verify English continues. Interrupt the publisher's LiveKit connection and verify clips take over. Record timing and any missing or repeated numbers.
3. Take the host offline for 5, 10 and 20 seconds separately. Allow catch-up between trials. Expect possible loss beyond ten seconds. Repeat on one listener and switch languages after recovery.
4. Compare delay at the beginning and end of a 25-minute run. Check that stopping releases the mic and cancels retries. Use separate rooms for longer rehearsals.

## How the shared channels work

- A Convex action checks the host key and rate limits, then [mints a streaming token](https://www.assemblyai.com/docs/streaming/api-spec/generate-streaming-token) with a 15-second redemption window. Treat it as sensitive until it expires. Redemption can be repeated during that window. TTS, speech-to-speech and LLM Gateway are disabled on that token.
- One Web Audio capture supplies 100 ms frames of mono 16 kHz signed PCM16 little-endian. The host sends them directly to [AssemblyAI streaming STT](https://www.assemblyai.com/docs/streaming/getting-started/transcribe-streaming-audio) using `assemblyai-stt-3-7-realtime`. A stream ID, connection attempt and turn order deduplicate final captions for the room lifetime. The client sends Terminate on stop, and warns after 30 seconds without a transcript only with sustained recent audio and stops after 90 seconds without one if the input is quiet. Recent audible input extends the cutoff to a maximum of 120 seconds. Capture stalls stop the mic after 30 seconds without frames. Speech during an outage can be lost.
- Fallback English uploads require the host key and active stream ID. Convex accepts 100–1,000 ms in 100 ms units, wraps PCM in WAV and atomically stores the file with its ordered metadata. The host sends a clip every second, independent of transcript finalization. During a stall it keeps up to three pending uploads and four unsent clips. It paces catch-up, skips the oldest unsent clip on overflow and warns the host. Stopping releases the mic immediately and allows up to 2.5 seconds for the last turn and eight seconds total for buffered uploads. A long outage can still cause gaps.
- Both translated languages are enabled. Each finalized caption creates a slot per language. Each job claims its slot before any provider call. Optional [Groq chat completions](https://console.groq.com/docs/text-chat) use the configured model with instructions to preserve meaning, Scripture, names and negations. Changed numeric chapter-and-verse references are rejected. Human review is still necessary. Host input is limited to 600 characters per field. Server translations can expand to 1,200 characters. Translation has a 12-second timeout and voice synthesis has 22 seconds within the overall job deadline.
- Translations are committed before [AssemblyAI TTS](https://www.assemblyai.com/docs/tts/getting-started/select-the-model) requests one 48 kbps mono MP3 from `assemblyai-tts-1-1` per language and turn. Convex stores one shared file and can send the opening audio through the existing subscription. The listener can download two consecutive ready translations concurrently and plays them in order. An explicit 429 or 503 allows one retry per job, including during translation. A recognized request for source text gets one stricter translation attempt before publication. Punctuation alone and common noise markers are ignored at capture. Timeouts and ambiguous failures do not trigger another billable attempt. A 40-second watchdog fails stuck jobs. Listeners share files and see the same order even when jobs finish out of order.
- The reader subscribes to the latest 24 segments of one channel. Up to three parts can be playing, queued or downloading at once. It can download English clips concurrently, keeping at most three English clips across downloads and playback. It schedules up to two clips in sequence, cancels stale downloads and sources on language change, and warns about missing sequences. Displayed delay estimates clip age minus playback position using device clocks. Over six seconds is labeled delayed. Clock skew, typed input, missing word timestamps and hardware buffering affect this estimate.

### Where listeners wait

Translated audio downloads have a 25-second timeout. English clips have 10 seconds. A listener waiting for generation sees a preparation status. A gap warning clears after a subsequent clip finishes playing.

The mic uses [low-latency turn detection](https://www.assemblyai.com/docs/streaming/turn-detection) with a 640 ms maximum silence. Once a partial arrives, the host asks for a final at a quiet frame after three seconds or at five seconds of continuous speech. Timing starts at the first word when available, otherwise at the first partial. Only finalized text is translated. Shorter phrases can split quotations or names and increase provider requests. Browser translation can start while a previous caption awaits acknowledgment. Publication stays in order.

By default Convex reads a [streamed MP3](https://www.assemblyai.com/docs/tts/api-reference/http-api/create-speech) and shares the first 8,640 bytes of compatible 24 kHz audio through the channel. Playback uses 1.416 seconds of that opening and continues from the same point in the completed file. A slow download can leave a gap. If the opening is unavailable or cannot be decoded, the player starts at the beginning of the full file. Short MP3s up to 8,640 bytes can arrive in full with the newest channel update. Set `TTS_DELIVERY=buffered` to disable early playback.

With the experimental `multipart` setting, [AssemblyAI HTTP streaming](https://www.assemblyai.com/docs/tts/api-reference/http-api/create-speech) lets Convex publish the first second once it has 1.1 seconds of generated audio. Later parts cover three seconds each, with the remainder saved when the stream ends. A short utterance can fit in one file. These lengths describe audio duration, not wall-clock wait. Each part requires a storage write and download. An interrupted stream leaves published parts and captions available and signals a gap.

When playback falls over six seconds behind and a newer turn exists, the player shortens internal near-silent pauses by up to 8% of the part duration. It keeps at least 120 ms per shortened pause. Speech plays at normal pitch and speed.

### Check narration delay

In a listener browser supporting User Timing, select French or Spanish, listen to a turn and inspect the latest scheduled turn in the developer console.

```js
console.table(performance.getEntriesByName("sermonbridge-narration").at(-1)?.detail)
```

The values in milliseconds cover capture to publication (including speech and recognition), publication to server translation, translation to first playable file, delivery and waiting to request it, download and decoding, and the remaining playback queue. The total estimates capture to scheduled start. Manual translations include their preparation in the first interval. Clock differences can skew cross-device values. This local measurement excludes headphone hardware and contains no sermon text, URLs or identifiers.

## Cost, retention and privacy

The first speech reservation or provider-backed caption opens a **30-minute room budget**. Reconnection does not reset it. Provider session limits can include a final-turn overrun. Typed input remains available. Limiters cover room creation, captions, uploads, tokens and provider-backed turns. Both translations may incur charges even with no listeners. Set provider spending limits before public use.

In addition to the optional guide, glossary and tab records described above, the room retains the latest 24 captions and up to 4,096 Scripture labels, turn numbers and a private parser cursor with up to 180 characters of unfinished input. Convex File Storage holds audio. Segment documents hold metadata, file IDs and up to 8,640 bytes of MP3 audio each. Scheduled deletion targets two minutes after each slot is created. The six-hour room cleanup also removes remaining files, turn receipts and metadata in batches. Anyone with the room code can read the room. Anyone with a file URL can download it until deletion. Already downloaded copies cannot be revoked.

AssemblyAI receives microphone audio and translated speech text. Groq receives English text when used. Browser fallback voices may use their own providers. Review provider retention separately. Optional Sentry events contain a generic message, screen and issue category with automatic integrations disabled. No sermon, room key, URL, credential or raw exception is added by the reporter.

## Deployment after approval

1. Select the intended Convex project and production deployment. Configure the Convex settings above. Configure provider usage limits.
2. From an authenticated checkout, run `npx convex deploy` for that project. V2 room fields are optional for existing rooms. Check schema validation, scheduled functions and storage availability.
3. Set the production `NEXT_PUBLIC_CONVEX_URL` and optional public DSN in the Next.js host before `npm run build`. Serve the build with `npm start` or the host’s Next.js runtime behind HTTPS. Ensure phones can reach both services, the AssemblyAI WebSocket and Convex storage URLs.
4. Rehearse with test content before sharing the QR code publicly. Check sanitized error reporting and file deletion.

## Verification

On 2026-12-26 all 233 tests, both TypeScript checks, lint and Webpack and Turbopack production builds passed locally. Simulated interruptions covered host buffering, continued English audio, listener resumption and prefetching. Live recovery and phone latency still need the [two-phone rehearsal](#rehearsal-on-two-phones).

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

For a live check, use a consenting speaker and two independent phones with headphones on a shared HTTPS site. Record a synchronized time reference for each phrase onset, its first final caption and the matching headphone output. Run 2–5 minutes, rotate through all three languages and compare multiple phrases. Cover late join, a network interruption, permission denial, pause, language changes and return to live. Check names, negations and quoted verses with bilingual listeners. Verify room ending blocks publication and expired files stop resolving. Record device, network and timing observations in [the Build Break log](hackathon.md).
