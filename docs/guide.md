# AmenLingo service and developer guide

[Project overview](../README.md) · [Setup](#development-with-convex-cloud) · [Run a service](#run-a-service) · [Privacy](#cost-retention-and-privacy) · [Verification](verification.md)

A pastor speaks English into one microphone. Congregants scan the room QR code, follow a link or enter a six-character code. They can read live captions, adjust the text size and listen through headphones in English, French or Spanish. No listener account is required.

English uses LiveKit WebRTC when configured and short Convex WAV clips otherwise. French and Spanish play shared AI voices. **Browser voice (fallback)** uses the listener’s own speech engine. Choose **Demo** in the navigation to open `/demo`. **Faith in the Middle of the Storm** follows Mark 4:35–41 in 28 captions. Both samples use bundled AssemblyAI MP3 narration in English, French and Spanish. Each caption stays on screen until its clip finishes. If an audio file fails or stalls for ten seconds, browser speech takes over for that caption. **Pause** holds both voice and text. Switching languages reads the current caption in the selected language. **Mute** switches to timed reading. If autoplay is blocked, tap **Listen** or choose **Read without audio**. Choose **Try “Love your neighbor”** for the shorter seven-caption sample. Neither demo requires a room, microphone or API key.

The home page offers **Join a service** and **Host a service** together. The public menu includes Demo. Only signed-in hosts see Library in their dashboard menu. Transitions respect reduced-motion preferences.

The header and hero share the rose waveform logo. The browser tab uses a matching SVG. To verify the demo audio manifest, run `node scripts/demo-audio.mjs --check` with Node 22.18+ or a current Node release. After editing the demo scripts, run `node --env-file=.env.local scripts/demo-audio.mjs` with an AssemblyAI key to regenerate missing or changed clips. This consumes provider credits. Keep the clips and manifest together in `public/demo-audio`. Playback uses static files and requires no provider calls.

## Translation

The sample titles have prepared French and Spanish translations. When Workers AI is configured, the host form requests translations of new service titles at creation. Convex uses the existing caption translator once per target language, including its retry for clarification responses. Listeners share the results, which also appear on the published guide. The host keeps the original title. Older guides and missing translations fall back to the original unless a prepared title matches.

[Open AmenLingo](https://sermon-bridge-seven.vercel.app). The public library starts in English. Choose English, French or Spanish above the heading. Guides opened from the library use the selected language. Live listeners, the sample demo and direct guide links without a language start in French.

The grey host panel shows green checks for configured or connected services. Before startup these checks reflect configuration only. The panel also shows queued speech, dropped audio and pending captions. **Last sent** follows each published caption as its translations arrive. **Hold caption** keeps that line selected while listeners continue receiving new lines. **Back to latest** resumes following.

Cloudflare Workers AI handles missing translations for live and typed English captions. Manual and prepared translations take priority. A caption can use two translation requests regardless of listener count. The host can manually repair a failed translation under **Last sent**. Browser language packs are disabled. The optional browser voice still reads translated text.

## Service preparation and study guides

When creating a room, optionally add a **Translation glossary**. Enter one row per term, for example `Holy Spirit | Saint-Esprit | Espíritu Santo`. A service accepts up to 30 rows. Longest whole terms match first, ignoring case. Cloudflare Workers AI translation preserves terms using temporary markers. A missing or duplicated marker causes that translation to fail. Human translations and prepared sample lines take priority. Check inflections, names and meaning with bilingual reviewers. The host glossary expires with the service.

Every new service publishes a guide automatically when the host ends it or the room expires. Get permission before starting. Anyone with a church link can browse its public guides at `/church/[churchId]`. Individual guide links also remain public. Convex retains every published English caption and available French and Spanish translations for new rooms beyond room expiry. The public guide keeps the title, date, a 16-line preview, up to five host selections, Scripture settings and references, study text and related results. Missing speech and failed translations cannot be recovered from this record. Only the owner can rename or delete a sermon in **Library** or **My archive**. Deletion requires confirmation and invalidates the guide link. Downloads and copies at external providers are outside this deletion. Hosting requires WorkOS sign-in. Any signed-in account can publish. The host dashboard lists only that account’s services and stores private service notes separately from public guides. There is no publisher moderation.

Use **Add to key teachings** under **Last sent** to prioritize the preacher’s main points. When configured and within limits, Workers AI receives the title, selections, reference labels and the complete English transcript in sections to write separate English, French and Spanish studies. Each covers the central teaching, reasoning, Scripture or examples, application and discussion. Check generated material against the sermon. A guided exercise uses sampled excerpts, available selections, recurring words and Scripture while writing is pending or unavailable. Empty services cannot supply sermon-specific teaching. **Continue reading** opens the full study.

Convex Workflow starts at publication when writing is configured and within limits. It saves progress every four sections, condenses long material into chronological notes and saves completed languages independently. A failed language gets another attempt after 30 seconds. Readers see a pending or unavailable message alongside the source material. Refreshing or closing the tab leaves backend jobs running. Ending the service still requires the host to send the end request or wait for room expiry.

Listeners see the guide after the service. Hosts get a link to the public guide. **Copy guide link** shares the stable public guide URL. **Download PDF** creates a paginated study guide in the selected language, including personal caption saves from the current tab. Private notes are excluded. Reader notes stay in this browser and are readable by anyone using the same profile. Older local saves remain private to that profile. Chat is temporary and clears on language change or reload. The offline demo stays separate from the public archive.

**Scripture** provides individual passage buttons and edition choices. Chapter-only references preview up to three verses. **Connections** checks the 24 most recent earlier guides and up to 24 of the newest guides dated at or after the current service, excluding itself. It ranks up to six matches by shared Scripture and topic overlap, with additional Supermemory matches when available. Opening an older guide picks up new matches automatically from retained samples, topic anchors and host selections. Open a comparison to see up to four shared passages, a matching topic, paired excerpts when a theme matches and the two guides’ teaching and practice when available. Earlier guides without a written study can show the first host selection. **Related sermons** lists linked titles. Shared themes and passages appear in **Connections**. Expand a comparison in **Connections** to read paired excerpts. Archive-only results expand there too. The Scripture tab uses the heading **Reference Scripture**.

**Search all sermons** in the current church library and **Search the transcript** inside **Full transcript** use Convex full-text search across available languages. Switch languages to read a result in translation. Missing translations show the original English. A passage link opens with the matching line highlighted and nearby lines for context. The topic map in **Connections** uses a curated multilingual vocabulary of 11 concepts. Select one to explore related passages across the library. Other keywords rely on indexed wording.

Deploy the Convex schema, component and functions before the updated client. The first guide publication triggers a batched index of existing public samples and selected teachings. The internal mutation `study:indexLegacy` can also start it earlier. Older services cannot regain missing captions. Backfilling sends no content to providers.

The library and guide show placeholders during loading. Search, pagination and passage requests show progress in the selected language. Loading animations respect reduced motion.

**Library** at `/host/library` is the English host view of published sermons. **My archive** lets the host keep private notes on past services. Use **Copy church link** on the overview to share the church’s read-only page. Five labeled demo sermons appear by default in both libraries. Hosts can turn them off on Overview. Existing choices are preserved across devices. Each page has one search for all visible sermons. Turning demos off also removes sample connections from church guides. Shared sample links still open directly. Church search and comparisons use church IDs, so identically named churches remain separate. Supermemory uses a separate namespace per church. Previously indexed passages from the shared namespace are excluded.

For a live walkthrough, use the [preaching script](../sermons/whos-carrying-your-corner.md). If you previously hid demo sermons, turn them back on in Overview before hosting. Read the spoken paragraphs and skip the italic cues. After ending the service, open its guide and compare shared references in Connections.

The sample studies use five simulated Sundays from November 22 through December 20, 2026. Each has three searchable paragraphs, a suggested practice and discussion questions. Enabling demos refreshes older samples in place and preserves bookmarks.

The studies work without model calls. With a Convex `SUPERMEMORY_API_KEY`, creating the first church or re-enabling demos schedules the five multilingual texts once in the reserved `sermonbridge-faith-demo-v2` namespace. Use a different `SERMON_NAMESPACE` for real services. The internal mutation `study:retryFaithArchive` retries failed demo uploads. Ask AI also requires Workers AI configuration.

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

Spoken pairs, explicit chapters, numbered books, same-chapter ranges and lists are supported. Short aliases and selected transcription variants need explicit citation syntax. Follow-ups such as “the next verse” use nearby context. Intervening unrelated speech clears it. Drafts stay on the host. Unfinished references can span turns. A trailing chapter or round spoken number can settle after 1.8 seconds without another final. Longer pauses, mistranscribed valid numbers and unusual phrasing can cause errors. Cross-chapter ranges and unnamed quotations are outside the detector. See [ROADMAP.md](../ROADMAP.md).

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

Follow the [README setup](../README.md#run-it-yourself). Next.js runs on your computer and connects to the selected Convex Cloud deployment. Use a development deployment for rehearsals. Services, storage and provider requests use that deployment’s data and quotas.

For an existing cloud project, run `npx convex dev` to sync backend changes and `npm run dev` in another terminal for the frontend. The bundled sample needs no backend. To regenerate its audio, supply a local `ASSEMBLYAI_API_KEY` to the generation script only.

### Configuration

| Name | Where | Purpose |
| --- | --- | --- |
| `NEXT_PUBLIC_CONVEX_URL` | Next.js build | Convex client URL for live rooms. |
| `ASSEMBLYAI_API_KEY` | Convex only | Enables streaming transcription, original audio during that stream, and French and Spanish TTS. |
| `LIVEKIT_URL`, `LIVEKIT_API_KEY`, `LIVEKIT_API_SECRET` | Convex only, optional | LiveKit project WebSocket URL (`wss://`) and server credentials. All three enable WebRTC for English. |
| `TTS_DELIVERY` | Convex only, optional | Leave unset for streamed MP3. Use `buffered` to wait for the full MP3, or `multipart` to test streamed WAV delivery. |
| `SUPERMEMORY_API_KEY` | Convex only | Enables connected guides with a dedicated namespace. |
| `SERMON_NAMESPACE` | Convex only | Dedicated Supermemory namespace of 3–64 letters, digits, underscores or hyphens. |
| `CLOUDFLARE_ACCOUNT_ID` | Convex for live microphone use | Account ID for Workers AI. Both the ID and token are required. |
| `CLOUDFLARE_API_TOKEN` | Convex for live microphone use | Enables connected guide answers and server translation for both live and typed captions. |
| `CLOUDFLARE_AI_MODEL` | Convex only, optional | Ask AI and translation model. Defaults to `@cf/ibm-granite/granite-4.0-h-micro`. |
| `NEXT_PUBLIC_SENTRY_DSN` | Next.js build, optional | Enables sanitized browser issue reports. |
| `CONVEX_DEPLOYMENT` | Convex CLI | Selects the project for development tooling. |

Set provider values in **Deployment Settings → Environment Variables** in the dashboard of the intended Convex backend. Secrets in Next.js `.env.local` alone do not configure Convex. Never give a provider key a `NEXT_PUBLIC_` prefix. Use separate development and production secrets.

For [Workers AI access](https://developers.cloudflare.com/workers-ai/get-started/rest-api/), create a token scoped to the intended Cloudflare account. Set the account ID and token together in Convex. Both features call the Cloudflare chat endpoint directly. No separate Worker is required. Check the [daily allowance and paid usage](https://developers.cloudflare.com/workers-ai/platform/pricing/) before enabling public access. The app’s hourly limits do not enforce a daily spending cap.

### Optional English WebRTC

Create a LiveKit Cloud project and set the three LiveKit variables on the intended Convex backend. Keep the API secret out of Next.js and browser code. The host needs AssemblyAI configured as usual. Pause and start the service again after configuration. The host publishes a clone of the existing audio track. While LiveKit is active the app skips English WAV uploads. The host card shows **LiveKit · Standby** when the backend has the WebSocket URL and both credentials.

After **Start service**, look just below the microphone controls. **Connecting to LiveKit…** changes to **LiveKit · Live** when the host publishes successfully. Choose **Open listener view → English**. The same source appears above the listener’s playback buttons. Tap **Headphones** if autoplay is blocked. **Short clips** means the host is using WAV uploads. If the host shows **LiveKit off**, check the selected Convex backend and its three variables. The sample and typed captions have no live mic.

Pause and captions-only mode stop audio subscriptions. French and Spanish normally use shared files.

Convex grants microphone and reference data publishing to the current host and subscription only to listeners. Join tokens expire within 60 seconds. The app also closes connections against the speech session deadline. If host setup fails or disconnects, English falls back to WAV clips. Speech during setup or handover can be missed. The host retries LiveKit after 5, 10, 15 seconds and so on, capped at 30 seconds. Connected listeners retry after 2, 4, 8 seconds and so on, capped at 30 seconds, or can tap **Retry**. LiveKit receives original audio and canonical Scripture announcements when enabled. Check [LiveKit quotas](https://docs.livekit.io/deploy/admin/quotas-and-limits/) before sharing a room. Each connected participant consumes minutes.

### Run a service

1. Choose **Host** and sign in. Enter the public church name on first use, then select **New service**. Use **Edit name** on the dashboard to change the name for future services. Enter a name. To resume, open the dashboard with the same account. Stop the first microphone before switching devices.
2. Share the QR code, link or code. Get the speaker’s consent to transmit speech, captions and audio. Encourage headphones to avoid feedback.
3. At the top of **Live captions**, wait for the room, settings and glossary to load. Start requires a connected room, AssemblyAI and Cloudflare configuration, and no pending caption sends. This checks configuration only. The microphone, transcription and optional LiveKit session connect after you press Start.
4. Choose **Start service** and grant microphone access. Wait for **Transcription · Live** and check the English audio source. LiveKit is preferred and short clips are the fallback. Cloudflare translates finalized captions and the backend prepares shared voices. **Pause service** releases the microphone and keeps the room open. Wait for the last caption before ending.
5. Live rooms try to start headphones automatically. If the browser blocks autoplay, tap a language or **Headphones**. For French or Spanish AI speech, choose **Tout écouter** or **Escuchar todo** to hear available turns in order (the default). Choose **Suivre le direct** or **Seguir en vivo** to catch up faster and allow skips. **Pause** holds playback, **Back to live** skips the backlog and **Captions only** stops shared audio. During French or Spanish playback, the large text follows the spoken turn. A newer translation appears immediately above it if the audio falls behind. Switching between them starts the same unfinished turn from its beginning in the new language. Completed turns are skipped. If the translation is pending, the reader waits for it. Their caption history also shows only the selected language. A gap or failed clip displays a warning. Browser voice is an explicit fallback that needs a matching installed voice.
6. **End service → End for everyone** stops the mic and waits for the final transcription and queued caption sends. Keep the tab open until the confirmation appears. If a final caption fails to send, cancel and type the missing words or confirm again to finish without them. Once the room ends, new publications stop. French and Spanish listeners already connected can finish queued audio before seeing the guide. Late translations update the stored transcript and guide excerpts.

Keep the listener tab open to recover missed French or Spanish turns. Reloading resets the playback position. Translated audio is available for ten minutes after the service by default, up to room expiry. English fallback clips expire after two minutes. Generation and retries remain subject to the room speech budget. Network interruptions, dropped input, unfinalized speech and provider errors can still leave gaps. The guide’s full transcript keeps the available text beyond the live window.

### Connection and Scripture feedback

Invalid references show the chapter or verse limits on the host, and incomplete references show a waiting message. Only validated references appear on listener cards.

## Audio architecture and recovery

[View the audio architecture diagram](../README.md#architecture).

The microphone starts distributing frames after the first AssemblyAI **Begin**. In [live-mic.ts](../lib/live-mic.ts), one capture owns the English track, fallback clip counter and upload queue. A transcription reconnect replaces just the speech socket. Deploy the updated [Convex token action](../convex/speech.ts) before the new client. It accepts the current stream ID for renewal, checks the host and remaining budget, and rejects stale sessions. Starting another mic still takes over the room.

| Interruption | Expected behavior |
| --- | --- |
| Convex socket drops | Healthy speech and LiveKit continue. Ten pending captions fit in the host queue. Further captions are skipped with a visible count until space opens. |
| Speech upload slows | When more than two seconds of audio are waiting in the socket, buffer new frames locally. Reconnect if congestion persists for another two seconds. |
| Speech socket drops | Retry after 1, 2, 4, 8 seconds and then every 15 seconds, subject to provider limits and the room deadline. During recovery the host keeps up to 100 unsent frames in memory. Older frames fall out first. |
| Speech resumes | Each new 100 ms tick sends up to two frames in order until caught up. Previously sent frames are never replayed. An unfinished phrase already sent to the old socket can be lost. |
| Host browser reports offline | Wait for the online event. After a minute offline the mic shuts down. Reconnecting cannot extend the 30-minute room budget. |
| LiveKit publisher fails | English switches to clips during retries. A listener losing only their LiveKit connection retries independently. Host clips are unavailable while the publisher remains live. |
| Listener goes offline | New clip downloads wait for connectivity within their existing timeout. Queued turns keep their order. After a download stall, [the player](../lib/player.ts) allows a third item for 30 seconds and still schedules at most two sources. |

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
- Translations are committed before [AssemblyAI TTS](https://www.assemblyai.com/docs/tts/getting-started/select-the-model) requests one 48 kbps mono MP3 from `assemblyai-tts-1-1` per language and turn. Convex stores one shared file and can send the opening audio through the existing subscription. The listener can download two consecutive ready translations concurrently and plays them in order. An explicit 429 or 503 allows one retry per job, including during translation. A recognized request for source text gets one stricter translation attempt before publication. Punctuation alone and common noise markers are ignored at capture. Ambiguous synthesis failures do not trigger another billable attempt. Temporary translation errors and first translations still pending at the 40-second deadline can retry once after five seconds with a fresh 40-second deadline. The job rejects stale results by attempt number. Listeners share files and see the same order even when jobs finish out of order.
- The reader subscribes to the latest 24 segments of one channel. If the next unfinished translated turn falls outside that window, the player requests overlapping pages of 24 segments and looks up the caption for the turn being heard. Up to three parts can be playing, queued or downloading at once. It can download English clips concurrently, keeping at most three English clips across downloads and playback. It schedules up to two clips in sequence, cancels stale downloads and sources on language change, and warns about missing sequences. Displayed delay estimates clip age minus playback position using device clocks. Over six seconds is labeled delayed. Clock skew, typed input, missing word timestamps and hardware buffering affect this estimate.

### Where listeners wait

Translated audio downloads have a 25-second timeout. English clips have 10 seconds. A listener waiting for generation sees a preparation status. A gap warning clears after a subsequent clip finishes playing.

The mic uses [low-latency turn detection](https://www.assemblyai.com/docs/streaming/turn-detection) with a 640 ms maximum silence. Once a partial arrives, the host asks for a final at a quiet frame after 2.5 seconds or at four seconds of continuous speech. Timing starts at the first word when available, otherwise at the first partial. Only finalized text is translated. Shorter phrases can split quotations or names and increase provider requests. Publication stays in order.

By default Convex reads a [streamed MP3](https://www.assemblyai.com/docs/tts/api-reference/http-api/create-speech) and shares the first 8,640 bytes of compatible 24 kHz audio through the channel. Playback uses 1.416 seconds of that opening and continues from the same point in the completed file. A slow download can leave a gap. If the opening is unavailable or cannot be decoded, the player starts at the beginning of the full file. Short MP3s up to 8,640 bytes can arrive in full with the newest channel update. Set `TTS_DELIVERY=buffered` to disable early playback.

With the experimental `multipart` setting, [AssemblyAI HTTP streaming](https://www.assemblyai.com/docs/tts/api-reference/http-api/create-speech) lets Convex publish the first second once it has 1.1 seconds of generated audio. Later parts cover three seconds each, with the remainder saved when the stream ends. A short utterance can fit in one file. These lengths describe audio duration, not wall-clock wait. Each part requires a storage write and download. An interrupted stream leaves published parts and captions available and signals a gap.

The [listening modes](../README.md#listening-modes) use capture times to measure the backlog. For eligible mono audio over six seconds behind, the player first shortens internal pauses, then uses waveform similarity overlap-add to shorten the remaining speech while preserving pitch. The speed shown includes both adjustments. MP3 previews play unchanged. Follow live can skip unscheduled turns when the newest ready turn is more than 30 seconds ahead. It never cuts off a multipart turn midway. The player displays the skipped count. Switching back cannot restore skipped turns.

### Check narration delay

In a listener browser supporting User Timing, select French or Spanish, listen to a turn and inspect the latest scheduled turn in the developer console.

```js
console.table(performance.getEntriesByName("amenlingo-narration").at(-1)?.detail)
```

The values in milliseconds cover capture to publication (including speech and recognition), publication to server translation, translation to first playable file, delivery and waiting to request it, download and decoding, and the remaining playback queue. The total estimates capture to scheduled start. Manual translations include their preparation in the first interval. Clock differences can skew cross-device values. This local measurement excludes headphone hardware and contains no sermon text, URLs or identifiers.

## Cost, retention and privacy

The first speech reservation or provider-backed caption opens a **30-minute room budget**. Reconnection does not reset it. Provider session limits can include a final-turn overrun. Typed input remains available. Limiters cover room creation, captions, uploads, tokens and provider-backed turns. Both translations may incur charges even with no listeners. Set provider spending limits before public use.

In addition to the public guide, glossary and tab records described above, the room retains the latest 24 captions and up to 4,096 Scripture labels, turn numbers and a private parser cursor with up to 180 characters of unfinished input. Convex File Storage holds audio. Segment documents hold metadata, file IDs and up to 8,640 bytes of MP3 audio each. English fallback files are scheduled for deletion two minutes after creation. Anyone with the room code can retrieve retained translated clips and their captions by sequence. Convex schedules batched deletion of French and Spanish audio when the host ends the service, after a grace period set by `AUDIO_GRACE_MINUTES` (default 10, range 2–60). The six-hour room cleanup also removes remaining files, turn receipts and metadata in batches. Anyone with the room code can read the room. Anyone with a file URL can download it until deletion. Already downloaded copies cannot be revoked.

AssemblyAI receives microphone audio and translated speech text. Cloudflare Workers AI receives English text when used. Browser fallback voices may use their own providers. Review provider retention separately. Optional Sentry events contain a generic message, screen and issue category with automatic integrations disabled. No sermon, room key, URL, credential or raw exception is added by the reporter.

## Deployment after approval

1. Select the intended Convex project and production deployment. Configure the Convex settings above. Configure provider usage limits.
2. From an authenticated checkout, run `npx convex deploy` for that project. V2 room fields are optional for existing rooms. Check schema validation, scheduled functions and storage availability.
3. Set the production `NEXT_PUBLIC_CONVEX_URL` and optional public DSN in the Next.js host before `npm run build`. Serve the build with `npm start` or the host’s Next.js runtime behind HTTPS. Ensure phones can reach both services, the AssemblyAI WebSocket and Convex storage URLs.
4. Rehearse with test content before sharing the QR code publicly. Check sanitized error reporting and file deletion.
