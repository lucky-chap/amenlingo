# SermonBridge V2

A pastor speaks English into one microphone. Congregants scan the room QR code, follow a link or enter a six-character code. They can read live captions, adjust the text size and listen through headphones in English, French or Spanish. No listener account is required.

English uses LiveKit WebRTC when configured and short Convex WAV clips otherwise. French and Spanish play shared AI voices. **Browser voice (fallback)** uses the listener’s own speech engine. Choose **Try a sample sermon** on the home page to open `/demo`. **Faith in the Middle of the Storm** follows Mark 4:35–41 in 28 captions. Both samples use bundled AssemblyAI MP3 narration in English, French and Spanish. Each caption stays on screen until its clip finishes. If an audio file fails or stalls for ten seconds, browser speech takes over for that caption. **Pause** holds both voice and text. Switching languages reads the current caption in the selected language. **Mute** switches to timed reading. If autoplay is blocked, tap **Listen** or choose **Read without audio**. Choose **Try “Love your neighbor”** for the shorter seven-caption sample. Neither demo requires a room, microphone or API key.

The home page offers **Join a service** and **Host a service** together. Fixed navigation also opens the library and demo. Transitions respect reduced-motion preferences.

The header and hero share the rose waveform logo. The browser tab uses a matching SVG. To verify the demo audio manifest, run `node scripts/demo-audio.mjs --check` with Node 22.18+ or a current Node release. After editing the demo scripts, run `node --env-file=.env.local scripts/demo-audio.mjs` with an AssemblyAI key to regenerate missing or changed clips. This consumes provider credits. Keep the clips and manifest together in `public/demo-audio`. Playback uses static files and requires no provider calls.

## Translation

[Open SermonBridge](https://sermon-bridge-seven.vercel.app). Live listeners, the sample demo and public guides start in French. Switch to English or Spanish in the language tabs.

The grey host panel shows green checks for configured or connected services. Before startup these checks reflect configuration only. The panel also shows queued speech, dropped audio and pending captions. **Last sent** follows each published caption as its translations arrive. **Hold caption** keeps that line selected while listeners continue receiving new lines. **Back to latest** resumes following.

Cloudflare Workers AI handles missing translations for live and typed English captions. Manual and prepared translations take priority. A caption can use two translation requests regardless of listener count. The host can manually repair a failed translation under **Last sent**. Browser language packs are disabled. The optional browser voice still reads translated text.

## Service preparation and study guides

When creating a room, optionally add a **Translation glossary**. Enter one row per term, for example `Holy Spirit | Saint-Esprit | Espíritu Santo`. A service accepts up to 30 rows. Longest whole terms match first, ignoring case. Cloudflare Workers AI translation preserves terms using temporary markers. A missing or duplicated marker causes that translation to fail. Human translations and prepared sample lines take priority. Check inflections, names and meaning with bilingual reviewers. The host glossary expires with the service.

Every new service publishes a guide automatically when the host ends it or the room expires. Get permission before starting. **Anyone can browse and read the guides** at `/recent`. Convex retains every published English caption and available French and Spanish translations for new rooms beyond room expiry. The public guide keeps the title, date, a 16-line preview, up to five host selections, Scripture settings and references, study text and related results. Missing speech and failed translations cannot be recovered from this record. There is no public edit or delete control. Anyone can also host, so this shared deployment has no publisher authentication or moderation.

Use **Add to key teachings** under **Last sent** to prioritize the preacher’s main points. When configured and within limits, Workers AI receives the title, selections, reference labels and the complete English transcript in sections to write separate English, French and Spanish studies. Each covers the central teaching, reasoning, Scripture or examples, application and discussion. Check generated material against the sermon. A guided exercise uses sampled excerpts, available selections, recurring words and Scripture while writing is pending or unavailable. Empty services cannot supply sermon-specific teaching. **Continue reading** opens the full study.

Convex Workflow starts at publication when writing is configured and within limits. It saves progress every four sections, condenses long material into chronological notes and saves completed languages independently. A failed language gets another attempt after 30 seconds. Readers see a pending or unavailable message alongside the source material. Refreshing or closing the tab leaves backend jobs running. Ending the service still requires the host to send the end request or wait for room expiry.

Listeners see the guide after the service. Hosts get a link to the public guide. **Copy guide link** shares the stable public guide URL. **Download guide** includes personal caption saves from the current tab. Notes stay in this browser and are readable by anyone using the same profile. Older local saves remain private to that profile. Chat is temporary and clears on language change or reload. The offline demo stays separate from the public archive.

**Scripture** provides individual passage buttons and edition choices. Chapter-only references preview up to three verses. **Connections** checks the 24 most recent earlier guides and up to 24 of the newest guides dated at or after the current service, excluding itself. It ranks up to six matches by shared Scripture and topic overlap, with additional Supermemory matches when available. Opening an older guide picks up new matches automatically from retained samples, topic anchors and host selections. Open a comparison to see up to four shared passages, a matching topic, paired excerpts when a theme matches and the two guides’ teaching and practice when available. Earlier guides without a written study can show the first host selection. **Related sermons** lists linked titles. Shared themes and passages appear in **Connections**. Expand a comparison in **Connections** to read paired excerpts. Archive-only results expand there too. The Scripture tab uses the heading **Reference Scripture**.

**Search all sermons** at `/recent` and **Search the transcript** inside **Full transcript** use Convex full-text search across available languages. Switch languages to read a result in translation. Missing translations show the original English. A passage link opens with the matching line highlighted and nearby lines for context. The topic map in **Connections** uses a curated multilingual vocabulary of 11 concepts. Select one to explore related passages across the library. Other keywords rely on indexed wording.

Deploy the Convex schema, component and functions before the updated client. The first guide publication triggers a batched index of existing public samples and selected teachings. The internal mutation `study:indexLegacy` can also start it earlier. Older services cannot regain missing captions. Backfilling sends no content to providers.

The library and guide show placeholders during loading. Search, pagination and passage requests show progress in the selected language. Loading animations respect reduced motion.

**Recent sermons** lists recorded services and five shared samples in one grid, newest first. The first visit to `/recent` calls `study:seedFaith` to create the samples once. Only sample cards carry a Demo label. **Hide demo** removes samples from the list, library search and related links on recorded guides for this browser. **Reveal demo** brings them back. Both labels follow the selected language. Topic search, AI evidence and Supermemory archives remain separate for samples and recorded services.

For a live walkthrough, use the [printable preaching script](sermons/whos-carrying-your-corner.pdf) or [editable version](sermons/whos-carrying-your-corner.md). Open Recent once with the samples visible, then host a service. Read the spoken paragraphs and skip the italic cues. After ending the service, open its guide and compare shared references in Connections.

The English, French and Spanish studies in `lib/faith-demos.ts` adapt Charles Spurgeon’s [Mr. Fearing Comforted](https://www.spurgeon.org/sermons/mr-fearing-comforted), [Faith and Regeneration](https://www.spurgeon.org/sermons/faith-and-regeneration), [Abraham’s Prompt Obedience to the Call of God](https://www.spurgeon.org/sermons/abrahams-prompt-obedience-to-the-call-of-god), [A Plain Answer to an Important Enquiry](https://www.spurgeon.org/sermons/a-plain-answer-to-an-important-enquiry) and [How Faith Comes](https://www.spurgeon.org/sermons/how-faith-comes). Obed is the preacher in a simulated series set on five Sundays from November 22 through December 20, 2026. These dates illustrate how the library works across weeks. The next visit to Recent refreshes older samples in place, preserving bookmarks. Each adaptation has three searchable paragraphs plus a suggested practice and discussion questions. Open Connections to compare the studies.

The studies work without model calls. With a Convex `SUPERMEMORY_API_KEY`, opening Recent schedules the five multilingual texts in the reserved `sermonbridge-faith-demo-v2` namespace. Use a different `SERMON_NAMESPACE` for real services. The internal mutation `study:retryFaithArchive` retries failed demo uploads. Ask AI also requires Workers AI configuration.

### Connected study guides

Configure a dedicated Supermemory namespace for this deployment. At service end, Convex searches [Supermemory](https://api.supermemory.ai/reference) for up to three earlier matches and submits numbered transcript sections of about 12,000 characters or less with the title, date, sequence range and all available translations. A batch sends up to eight sections. Rooms with outstanding translated text can wait 42 seconds before indexing. Search failure skips indexing. Acceptance does not guarantee completed indexing. Supermemory retains its own copies. The public Convex guide remains available independently.

**Ask AI** offers editable starter questions. It retrieves matching lines and neighboring context from the current guide and up to three earlier public sermons. Linked citations open the evidence in its original context. It automatically searches the configured archive for each question, including Scripture questions. It can send the question, previous exchange, retrieved excerpts and Bible text to Cloudflare Workers AI. Avoid personal information. Questions are limited to 160 characters and model answers to 220 tokens. Convex retrieves up to four passages from GetBible using the service edition for the chat language or its default. Direct readings display validated text with up to three verses per chapter or five per range. Each request consumes a question allowance. Guide writing and archive indexing each allow 12 services per hour with a burst of three. Writing makes a call per language. Long services, section summaries, retries and archive uploads can increase provider usage. Questions allow 12 per guide per hour with a burst of three and 40 per deployment per hour with a burst of five.

**Test microphone locally** measures three seconds of input without transmitting it. Check for low input or clipping before starting. The host sees approximate active tabs per language, refreshed every ten seconds. Each tab sends a random identifier and language on join, on language changes and every 25 seconds. Counts cover the last minute, capped at 500 recent tabs. Background throttling and rate limits can affect counts. Convex prunes stale records during subsequent heartbeats and deletes remaining records at room expiry.

The host sees available server translation and voice readiness times. Server timings depend on clock alignment and exclude listener buffering and physical playback. Sync the updated Convex backend and frontend together to enable these features.

## Scripture reader

The reader shows one edition at a time. Automatic detection and personal Bible choices remain available in the reader. The host setup panel for Scripture has been removed.

In the storm demo, advance to caption four. The current passage opens automatically. Previous references remain expandable. A listener’s Bible choice is stored separately for each language when local storage is available. Select **Service default** to follow the host again.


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

For an existing Convex Cloud project, point `NEXT_PUBLIC_CONVEX_URL` at the development backend that serves this app. Open the printed Next.js address and choose **Host a service**. Check for **Convex Cloud · Mic enabled · Cloudflare Workers AI translation enabled**. These indicators reflect key presence. A working token and live translation still depend on each provider accepting requests. Keep your existing host tab open when refreshing.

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
| `CLOUDFLARE_ACCOUNT_ID` | Convex for live microphone use | Account ID for Workers AI. Both the ID and token are required. |
| `CLOUDFLARE_API_TOKEN` | Convex for live microphone use | Enables connected guide answers and server translation for both live and typed captions. |
| `CLOUDFLARE_AI_MODEL` | Convex only, optional | Ask AI and translation model. Defaults to `@cf/ibm-granite/granite-4.0-h-micro`. |
| `NEXT_PUBLIC_SENTRY_DSN` | Next.js build, optional | Enables sanitized browser issue reports. |
| `CONVEX_DEPLOYMENT` | Convex CLI | Selects the project for development tooling. The local launcher isolates this selection. |

Set provider values in **Deployment Settings → Environment Variables** in the dashboard of the intended Convex backend. For local use select the dashboard printed by the local launcher. Secrets in Next.js `.env.local` alone do not configure Convex. Never give a provider key a `NEXT_PUBLIC_` prefix. Use separate development and production secrets.

For [Workers AI access](https://developers.cloudflare.com/workers-ai/get-started/rest-api/), create a token scoped to the intended Cloudflare account. Set the account ID and token together in Convex. Both features call the Cloudflare chat endpoint directly. No separate Worker is required. Check the [daily allowance and paid usage](https://developers.cloudflare.com/workers-ai/platform/pricing/) before enabling public access. The app’s hourly limits do not enforce a daily spending cap.

### Optional English WebRTC

Create a LiveKit Cloud project and set the three LiveKit variables on the intended Convex backend. Keep the API secret out of Next.js and browser code. The host needs AssemblyAI configured as usual. Pause and start the service again after configuration. The host publishes a clone of the existing audio track. While LiveKit is active the app skips English WAV uploads. The host card shows **LiveKit · Standby** when the backend has the WebSocket URL and both credentials.

After **Start service**, look just below the microphone controls. **Connecting to LiveKit…** changes to **LiveKit · Live** when the host publishes successfully. Choose **Open listener view → English**. The same source appears above the listener’s playback buttons. Tap **Headphones** if autoplay is blocked. **Short clips** means the host is using WAV uploads. If the host shows **LiveKit off**, check the selected Convex backend and its three variables. The sample and typed captions have no live mic.

Pause and captions-only mode stop audio subscriptions. French and Spanish normally use shared files.

Convex grants microphone and reference data publishing to the current host and subscription only to listeners. Join tokens expire within 60 seconds. The app also closes connections against the speech session deadline. If host setup fails or disconnects, English falls back to WAV clips. Speech during setup or handover can be missed. The host retries LiveKit after 5, 10, 15 seconds and so on, capped at 30 seconds. Connected listeners retry after 2, 4, 8 seconds and so on, capped at 30 seconds, or can tap **Retry**. LiveKit receives original audio and canonical Scripture announcements when enabled. Check [LiveKit quotas](https://docs.livekit.io/deploy/admin/quotas-and-limits/) before sharing a room. Each connected participant consumes minutes.

### Run a service

1. Choose **Host a service** and enter a name. Keep the host tab open. Its private key stays in tab session storage. Reloading retains it, closing the tab can lose it.
2. Share the QR code, link or code. Get the speaker’s consent to transmit speech, captions and audio. Encourage headphones to avoid feedback.
3. At the top of **Live captions**, wait for the room, settings and glossary to load. Start requires a connected room, AssemblyAI and Cloudflare configuration, and no pending caption sends. This checks configuration only. The microphone, transcription and optional LiveKit session connect after you press Start.
4. Choose **Start service** and grant microphone access. Wait for **Transcription · Live** and check the English audio source. LiveKit is preferred and short clips are the fallback. Cloudflare translates finalized captions and the backend prepares shared voices. **Pause service** releases the microphone and keeps the room open. Wait for the last caption before ending.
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
  STT -->|Final turns| Host[Host queue]
  Host --> Room[Convex room and Cloudflare translation]
  Room --> Captions[Reader captions and Scripture]
  Room --> Voice[AssemblyAI speech synthesis]
  Voice --> Files[Shared French and Spanish audio in Convex]
  Files --> Player[Listener Web Audio queue]
```

The microphone starts distributing frames after the first AssemblyAI **Begin**. In [live-mic.ts](lib/live-mic.ts), one capture owns the English track, fallback clip counter and upload queue. A transcription reconnect replaces just the speech socket. Deploy the updated [Convex token action](convex/speech.ts) before the new client. It accepts the current stream ID for renewal, checks the host and remaining budget, and rejects stale sessions. Starting another mic still takes over the room.

| Interruption | Expected behavior |
| --- | --- |
| Convex socket drops | Healthy speech and LiveKit continue. Ten pending captions fit in the host queue. Further captions are skipped with a visible count until space opens. |
| Speech upload slows | When more than two seconds of audio are waiting in the socket, buffer new frames locally. Reconnect if congestion persists for another two seconds. |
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
- Both translated languages are enabled. Each finalized caption creates a slot per language. Each job claims its slot before any provider call. [Cloudflare Workers AI chat completions](https://developers.cloudflare.com/workers-ai/configuration/open-ai-compatibility/) use the configured model with instructions to preserve meaning, Scripture, names and negations. Changed numeric chapter-and-verse references are rejected. Human review is still necessary. Host input is limited to 600 characters per field. Server translations can expand to 1,200 characters. Translation has a 12-second timeout and voice synthesis has 22 seconds within the overall job deadline.
- Translations are committed before [AssemblyAI TTS](https://www.assemblyai.com/docs/tts/getting-started/select-the-model) requests one 48 kbps mono MP3 from `assemblyai-tts-1-1` per language and turn. Convex stores one shared file and can send the opening audio through the existing subscription. The listener can download two consecutive ready translations concurrently and plays them in order. An explicit 429 or 503 allows one retry per job, including during translation. A recognized request for source text gets one stricter translation attempt before publication. Punctuation alone and common noise markers are ignored at capture. Timeouts and ambiguous failures do not trigger another billable attempt. A 40-second watchdog fails stuck jobs. Listeners share files and see the same order even when jobs finish out of order.
- The reader subscribes to the latest 24 segments of one channel. Up to three parts can be playing, queued or downloading at once. It can download English clips concurrently, keeping at most three English clips across downloads and playback. It schedules up to two clips in sequence, cancels stale downloads and sources on language change, and warns about missing sequences. Displayed delay estimates clip age minus playback position using device clocks. Over six seconds is labeled delayed. Clock skew, typed input, missing word timestamps and hardware buffering affect this estimate.

### Where listeners wait

Translated audio downloads have a 25-second timeout. English clips have 10 seconds. A listener waiting for generation sees a preparation status. A gap warning clears after a subsequent clip finishes playing.

The mic uses [low-latency turn detection](https://www.assemblyai.com/docs/streaming/turn-detection) with a 640 ms maximum silence. Once a partial arrives, the host asks for a final at a quiet frame after 2.5 seconds or at four seconds of continuous speech. Timing starts at the first word when available, otherwise at the first partial. Only finalized text is translated. Shorter phrases can split quotations or names and increase provider requests. Publication stays in order.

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

In addition to the public guide, glossary and tab records described above, the room retains the latest 24 captions and up to 4,096 Scripture labels, turn numbers and a private parser cursor with up to 180 characters of unfinished input. Convex File Storage holds audio. Segment documents hold metadata, file IDs and up to 8,640 bytes of MP3 audio each. Scheduled deletion targets two minutes after each slot is created. The six-hour room cleanup also removes remaining files, turn receipts and metadata in batches. Anyone with the room code can read the room. Anyone with a file URL can download it until deletion. Already downloaded copies cannot be revoked.

AssemblyAI receives microphone audio and translated speech text. Cloudflare Workers AI receives English text when used. Browser fallback voices may use their own providers. Review provider retention separately. Optional Sentry events contain a generic message, screen and issue category with automatic integrations disabled. No sermon, room key, URL, credential or raw exception is added by the reporter.

## Deployment after approval

1. Select the intended Convex project and production deployment. Configure the Convex settings above. Configure provider usage limits.
2. From an authenticated checkout, run `npx convex deploy` for that project. V2 room fields are optional for existing rooms. Check schema validation, scheduled functions and storage availability.
3. Set the production `NEXT_PUBLIC_CONVEX_URL` and optional public DSN in the Next.js host before `npm run build`. Serve the build with `npm start` or the host’s Next.js runtime behind HTTPS. Ensure phones can reach both services, the AssemblyAI WebSocket and Convex storage URLs.
4. Rehearse with test content before sharing the QR code publicly. Check sanitized error reporting and file deletion.

## Verification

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
