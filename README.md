# SermonBridge V2

A pastor speaks English into one microphone. Congregants scan the room QR code, follow a link or enter a six-character code. They can read live captions, adjust the text size and listen through headphones in English, French or Spanish. No listener account is required.

English uses LiveKit WebRTC when configured and short Convex WAV clips otherwise. French and Spanish play shared AI voices. **Browser voice (fallback)** uses the listener’s own speech engine. Choose **Try a sample sermon** on the home page to open `/demo`. **Faith in the Middle of the Storm** follows Mark 4:35–41 in 28 captions. Narration starts automatically and each caption stays on screen until the browser voice finishes it. **Pause** holds both voice and text. Switching languages reads the current caption in the selected language. **Mute** switches to timed reading. If autoplay is blocked, tap **Listen** or choose **Read without audio**. Choose **Try “Love your neighbor”** for the shorter seven-caption sample. Neither demo requires a room, host access code, microphone or API key.

## Scripture reader

Open the sample sermon and advance to caption four. Expand the Scripture reference below the controls to read the passage. Choose a Bible version in the Scripture card. The browser remembers a separate choice per language when local storage is available. Choose the service default to follow the host again.

- English supports King James, American Standard, World English and Young’s Literal.
- French supports Louis Segond 1910, Darby and Martin 1744.
- Spanish supports Reina-Valera 1909 and Sagradas Escrituras 1569.

Hosts can expand **Scripture and Bible versions** in Live captions to set defaults for the current service and pin a reference such as `John 3:16` or `Mark 4:35-41`. Save an empty reference to unpin. A pin appears first, even before captions arrive. The host controls require the updated Convex schema and room functions.

The newest reference appears first, followed by earlier references still in the caption window.

Detection runs locally on the English captions up to the displayed turn. It recognizes full book names with references such as “John 3:16” or “Mark chapter four, verses thirty-five through forty-one”. Spoken pairs such as “John three sixteen” and immediate follow-ups such as “and verse seventeen” also work. Live references follow audio playback or the latest English caption even when a translation is missing. It handles 66 books and same-chapter ranges. It does not infer citations from quotations. Book names and chapter limits in `lib/books.json` come from [GetBible](https://api.getbible.net/v2/translations.json), using KJV verse numbering. Other editions can differ.

Expanding a passage requests a chapter from GetBible in the selected edition. The provider receives the listener’s IP address and requested edition, book and chapter. The request omits credentials, referrer, captions and room code. Captions keep working if the lookup fails. See the [church feature roadmap](TODO.md#church-feature-roadmap).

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
| `GROQ_API_KEY` | Convex only, optional | Enables automatic server translation of missing text. Omit for manual or supported host-browser translation. |
| `GROQ_MODEL` | Convex only, optional | Translation model ID. Defaults to `llama-3.3-70b-versatile`. |
| `HOST_ACCESS_CODE` | Convex only, recommended before enabling paid services | A long random passphrase required to create new rooms. Without it anyone can create a room and consume the configured provider budget. Existing room keys remain valid. |
| `NEXT_PUBLIC_SENTRY_DSN` | Next.js build, optional | Enables sanitized browser issue reports. |
| `CONVEX_DEPLOYMENT` | Convex CLI | Selects the project for development tooling. The local launcher isolates this selection. |

Set provider values in **Deployment Settings → Environment Variables** in the dashboard of the intended Convex backend. For local use select the dashboard printed by the local launcher. Secrets in Next.js `.env.local` alone do not configure Convex. Never give a provider key a `NEXT_PUBLIC_` prefix. Use separate development and production secrets.

### Optional English WebRTC

Create a LiveKit Cloud project and set the three LiveKit variables on the intended Convex backend. Keep the API secret out of Next.js and browser code. The host needs AssemblyAI configured as usual. Restart the mic after configuration. The host publishes a clone of the existing audio track. While LiveKit is active the app skips English WAV uploads. The host shows **LiveKit configured** when the backend has the WebSocket URL and both credentials.

After **Start mic**, look just below the microphone controls. **Connecting to LiveKit…** changes to **Original microphone · LiveKit** when the host publishes successfully. Choose **Open listener view → English**. The same source appears above the listener’s playback buttons. Tap **Headphones** if autoplay is blocked. **Original microphone · Short clips** means the host is using WAV uploads. If the host shows **LiveKit off**, check the selected Convex backend and its three variables. The sample and typed captions have no live mic.

Pause, captions only and switching languages disconnect that listener. Resuming rejoins live. French and Spanish continue using shared files.

Convex grants microphone publishing to the current host and subscription only to listeners. Join tokens expire within 60 seconds. The app also closes connections against the speech session deadline. If host setup fails or disconnects, English falls back to WAV clips. Speech during setup or handover can be missed. A listener with a failed connection can tap **Retry**. LiveKit receives original audio when enabled. Check [LiveKit quotas](https://docs.livekit.io/deploy/admin/quotas-and-limits/) before sharing a room. Each connected participant consumes minutes.

### Run a service

1. Choose **Host a service**, enter a name and, if enabled, the host access code. Keep the host tab open. Its private key stays in tab session storage. Reloading retains it, closing the tab can lose it.
2. Share the QR code, link or code. Get the speaker’s consent to transmit speech, captions and audio. Encourage headphones to avoid feedback.
3. With Groq configured, the host first uses any already installed, available browser translation packs independently. Groq fills remaining gaps and can still return a rate limit. Alternatively choose **Browser translation** on a supported desktop browser and wait for both language packs. If server translation fails, check **Last sent** for the reason, use **Retry with browser translation** or **Enter translation manually** while the failed line is still the newest and its audio slot exists, and enable **Browser translation** for subsequent captions. Manual translations take precedence. Explicitly enabling browser translation disables Groq for that turn, even if one language fails.
4. Choose **Start mic** and grant access. Speak after the connection opens. Interim speech stays on the host. Choose **Stop mic** and allow the final caption to arrive before ending. If the mic is unavailable, type English or choose **Use sample line** to step through the storm sermon, review translations and send. Typed lines have no original microphone audio.
5. Live rooms try to start headphones automatically. If the browser blocks autoplay, tap a language or **Headphones**. **Pause** holds playback, **Back to live** skips the backlog and **Captions only** stops shared audio. During French or Spanish playback, the large text follows the spoken turn. A newer translation appears immediately above it if the audio falls behind. Switching between them starts the same unfinished turn from its beginning in the new language. Completed turns are skipped. If the translation is pending, the reader waits for it. Their caption history also shows only the selected language. A gap or failed clip displays a warning. Browser voice is an explicit fallback that needs a matching installed voice.
6. **End service → End for everyone** blocks new publications and stops the host mic. The final captions remain readable until the six-hour room expiry.

## How the shared channels work

- A Convex action checks the host key and rate limits, then [mints a streaming token](https://www.assemblyai.com/docs/streaming/api-spec/generate-streaming-token) with a 15-second redemption window. Treat it as sensitive until it expires. Redemption can be repeated during that window. TTS, speech-to-speech and LLM Gateway are disabled on that token.
- One Web Audio capture supplies 100 ms frames of mono 16 kHz signed PCM16 little-endian. The host sends them directly to [AssemblyAI streaming STT](https://www.assemblyai.com/docs/streaming/getting-started/transcribe-streaming-audio) using `assemblyai-stt-3-7-realtime`. A stream ID and turn order deduplicate final captions for the room lifetime. The client sends Terminate on stop, makes up to three reconnect attempts, and warns after 30 seconds without a transcript only with sustained recent audio and stops after 90 seconds without one if the input is quiet. Recent audible input extends the cutoff to a maximum of 120 seconds. Capture stalls stop the mic after 30 seconds without frames. Speech during an outage can be lost.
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

The room retains the latest 24 captions and up to 64 earlier Scripture references without their source text. Convex File Storage holds audio. Segment documents hold metadata, file IDs and up to 8,640 bytes of MP3 audio each. Scheduled deletion targets two minutes after each slot is created. The six-hour room cleanup also removes remaining files, turn receipts and metadata in batches. Anyone with the room code can read the room. Anyone with a file URL can download it until deletion. Already downloaded copies cannot be revoked.

AssemblyAI receives microphone audio and translated speech text. Groq receives English text when used. Browser fallback voices may use their own providers. Review provider retention separately. Optional Sentry events contain a generic message, screen and issue category with automatic integrations disabled. No sermon, room key, URL, credential or raw exception is added by the reporter.

## Deployment after approval

1. Select the intended Convex project and production deployment. Configure the Convex settings above, including a strong host access code. Configure provider usage limits.
2. From an authenticated checkout, run `npx convex deploy` for that project. V2 room fields are optional for existing rooms. Check schema validation, scheduled functions and storage availability.
3. Set the production `NEXT_PUBLIC_CONVEX_URL` and optional public DSN in the Next.js host before `npm run build`. Serve the build with `npm start` or the host’s Next.js runtime behind HTTPS. Ensure phones can reach both services, the AssemblyAI WebSocket and Convex storage URLs.
4. Rehearse with test content before sharing the QR code publicly. Check sanitized error reporting and file deletion.

## Verification

```sh
npm test
npm run typecheck
npm run lint
npm run build
```

The latest local run passed 86 tests, TypeScript and ESLint. Installed language packs and caption rollover were simulated. In an earlier check on 2026-12-24 all 82 tests, TypeScript, ESLint and the Turbopack production build passed. At 375 px, Chromium displayed all seven verses from the demo passage in all nine editions using live GetBible responses and restored each language preference after reload. The earlier three-edition check also verified retry after a simulated failure. Live microphone detection remains unverified.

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
