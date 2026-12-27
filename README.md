# AmenLingo

**[View Video Demo](https://www.youtube.com/watch?v=YOUR_VIDEO_ID)** · **[Live App](https://sermon-bridge-seven.vercel.app/)**

My pastor once went to preach in a community where the people he’d come to meet didn’t understand English. We couldn’t find an interpreter. That day, he couldn’t preach to them and only the English-speaking congregants understood him.

I kept coming back to one question. **What good is a microphone if everyone can hear you and no one understands you?**

I built AmenLingo so someone in that congregation could take out their phone, choose a supported language and follow along from the first verse.

## One sermon, three languages

The pastor speaks in English. You scan a QR code, put on your headphones and choose English, French or Spanish. You can listen, read live captions or do both. No listener account is needed.

When the pastor says “Mark chapter two, verse five,” you can open the passage right there. After church, search for the part you remember, read it in context and see how it connects to last Sunday’s message.

**Try it.** Play the short preview on the home page and switch languages to hear the same line in another voice. Then sign in, enable demo sermons on Overview and search Library for _faith_ and open **Connections** to compare two Sundays side by side.

**Before hosting**, get permission. Live services automatically publish a public guide with the transcript and available translations. AI can make mistakes. Check important wording against the original.

## Architecture

The host captures the microphone once. English listeners can hear that audio over LiveKit while transcription runs. French and Spanish listeners receive translated captions and speech generated once per turn and language, shared across the congregation.

```mermaid
flowchart TD
  Host[Host signed in with WorkOS] --> Room[Convex room and access checks]
  Host --> Mic[Microphone]
  Room -->|Short-lived grants| LK[LiveKit WebRTC]
  Mic -->|Cloned track| LK
  LK --> EN[English listener]
  Mic --> PCM[AudioWorklet, 100 ms frames]
  PCM -->|English fallback| WAV[Convex WAV clips]
  WAV --> EN
  PCM -->|Up to 10 seconds buffered| STT[AssemblyAI streaming transcription]
  STT -->|Final turns| Queue[Host caption queue]
  Queue --> Room
  Room -->|Realtime subscription| Reader[Captions and Scripture]
  Room --> Jobs[Convex jobs per turn and language]
  Jobs --> AI[Cloudflare Workers AI]
  AI -->|Translated text| Text[Convex captions and transcript]
  Text --> Reader
  Jobs -->|After saving the translation| Voice[AssemblyAI speech synthesis]
  Voice --> Clips[Convex audio storage and channel updates]
  Clips --> Player[Ordered playback on each phone]
  Text --> Guide[Published guide and searchable transcript]
  Room -->|End service| Guide
```

### Why we added LiveKit for the English microphone

We used Convex for real-time delivery from the start. Our [first audio pipeline](https://github.com/lucky-chap/sermon-bridge/commit/5959a3123fa1022068fe63b3dbb2608d427b0844) sent roughly one second of English audio at a time. Each clip had to be recorded, uploaded and stored before a listener could fetch, decode and play it. A fast subscription update could tell a phone that a clip was ready, but the phone still had to get the audio.

In a [December 23 rehearsal](./hackathon.md#2026-12-23---5959a31), two Chromium sessions used a synthetic microphone and Convex Cloud development. We held upload acknowledgments for 4.4 seconds. All 13 clips reached Web Audio, yet the delay from capture to scheduled playback grew from **5.97 to 16.29 seconds**. This measured a deliberately stalled clip pipeline. We did not measure physical headphone delay or compare the two transports head to head.

We [added LiveKit](https://github.com/lucky-chap/sermon-bridge/commit/a64d2b80f9d40c53fe40adbe721c8ba9dac3bd13) so the original microphone track can travel continuously over WebRTC without waiting for file uploads or transcription. Convex authorizes access and still carries English WAV clips if the host cannot use the relay.

**Convex still runs the real-time service.** It synchronizes captions, Scripture, room state and audio availability. A Spanish phrase can finish generating before the previous one. Sequence numbers let each phone play them in order, pause independently and follow the matching text. Moving those clips to a different transport alone would leave the time spent recognizing, translating and speaking each phrase unchanged.

### What happens when the preacher finishes first

**End service** stops capture and waits for final transcription and queued caption sends. Once Convex closes the room to new captions, accepted jobs can still finish within their existing deadlines. Connected French and Spanish listeners can finish playback before the guide opens. Late translations update the transcript and guide excerpts. Keep the host tab open until the end confirmation appears.

If five seconds of preaching produce six seconds of translated speech, a listener falls a minute behind in five minutes even with instant delivery. The player already shortens some internal pauses when more than six seconds behind. **Back to live** intentionally skips queued speech. Listeners who want every remaining turn should let playback continue.

### How we would improve catch-up next

These are proposed changes. The current limits still apply.

| Current limit                                                                            | Next improvement                                                                                                                                                                                                                                     |
| ---------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| The live feed exposes 24 turns and audio expires after two minutes.                      | Track the last fully played turn per language on each phone. Fetch missing turns by sequence in small batches. Keep audio for a bounded catch-up period after the service, then offer the matching transcript passage for expired clips.             |
| A generation job times out after 40 seconds. A 30-minute speech budget applies per room. | Separate live deadlines from background repair. Retry temporary failures with capped backoff, reuse completed translations and prevent duplicate playback. Size the room budget for the expected service length and provider cost before raising it. |
| Translated speech can run longer than the original.                                      | Offer modest, pitch-preserving playback acceleration with listener control. Test comprehension with French and Spanish speakers before making it automatic.                                                                                          |
| The host buffers ten seconds of unsent microphone audio and ten pending captions.        | Warn before overflow and retain finalized, unacknowledged captions for retry using their existing turn IDs. Flag missing audio explicitly. Words that were never captured cannot be reconstructed reliably.                                          |

**How to measure the bottleneck.** During a rehearsal, read numbered phrases quickly, end immediately and check the final number heard on each phone. Repeat with one phone briefly offline. On a listener’s browser, inspect the latest translated turn in DevTools.

```js
performance.getEntriesByName("amenlingo-narration").at(-1)?.detail
```

Compare `translationMs`, `firstAudioMs`, `fetchDecodeMs` and `queueMs` near the start and end. Growing queue time with steady generation times points to playback falling behind. These are [scheduling estimates](lib/player.ts). Check actual headphone timing separately and keep device clocks aligned for cross-device measurements.

## Run it yourself

Install Node.js 22.12 or newer and Bun. Run these commands from the repository root.

```sh
bun install --frozen-lockfile
bun run dev
```

Open [the bundled demo](http://localhost:3000/demo) to check the frontend without accounts or API keys. For hosting, stop the frontend while you configure the backend below.

### 1. Connect Convex and WorkOS

1. In terminal one, run `npx convex dev`. Sign in to Convex and select the existing project or create a development project. Use a cloud development deployment for the steps below. Check the deployment name before adding credentials.
2. The repository’s [convex.json](convex.json) configures [AuthKit provisioning](https://docs.convex.dev/auth/authkit/auto-provision) for development. Follow the CLI prompts to provision WorkOS. To reuse an existing WorkOS development app, set its `WORKOS_CLIENT_ID` and `WORKOS_API_KEY` on the Convex development deployment and rerun the command. Keep the CLI-generated values in `.env.local`.
3. Open the [Convex dashboard](https://dashboard.convex.dev/) and select the same project and deployment. Under **Deployment Settings → Environment Variables**, confirm the two WorkOS values. Open `https://api.workos.com/user_management/APP_CLIENT_ID/.well-known/openid-configuration` with your application client ID in place of `APP_CLIENT_ID`. Use only the public ID in this URL.
4. For the default WorkOS issuer, copy the final `client_…` identifier from the returned `issuer` and check that it matches the identifier in `jwks_uri`. Set **WORKOS_ENVIRONMENT_CLIENT_ID** on Convex to that identifier. This project requires it even when it matches the application ID. If the first sync reports a missing environment variable, add it now and rerun `npx convex dev`. Leave that process running until it reports that functions are ready. It syncs the schema, indexes, functions, rate limiter and workflow component.
5. In WorkOS, confirm the redirect URI is `http://localhost:3000/callback`, the app homepage and sign-out destination are `http://localhost:3000`, and a sign-in method is enabled. Keep the port consistent with [convex.json](convex.json).

### 2. Check the local environment

Use [.env.example](.env.example) as a checklist. Keep any existing `.env.local` values generated by the CLI. Generate a cookie secret once with `openssl rand -hex 32` and paste the output into `WORKOS_COOKIE_PASSWORD`. Keep the file out of Git. Only values prefixed with `NEXT_PUBLIC_` are intended for browser use.

| Variable in `.env.local`             | Where to get it                                                        |
| ------------------------------------ | ---------------------------------------------------------------------- |
| `CONVEX_DEPLOYMENT`                  | CLI development target such as `dev:your-deployment`                   |
| `NEXT_PUBLIC_CONVEX_URL`             | Matching deployment URL such as `https://your-deployment.convex.cloud` |
| `WORKOS_CLIENT_ID`, `WORKOS_API_KEY` | Same application credentials as Convex development                     |
| `NEXT_PUBLIC_WORKOS_REDIRECT_URI`    | `http://localhost:3000/callback`                                       |
| `WORKOS_COOKIE_PASSWORD`             | Generated secret above, kept stable across restarts                    |
| `NEXT_PUBLIC_SENTRY_DSN`             | Optional browser error reporting                                       |

In terminal two, run `bun run dev`. Restart Next.js after changes to `.env.local`. Open [Host](http://localhost:3000/host), sign in and enter your church name. Verify that Overview, Library and My archive open. Sign out and sign back in to check the saved profile.

If Convex reports **No auth provider found matching the given token**, check both deployment values, then compare the application and environment client IDs again. [The auth configuration](convex/auth.config.ts) uses the environment ID for issuer and signing keys. [Host access](convex/access.ts) checks the application ID. After correcting either, sync Convex, restart Next.js and sign in again.

### 3. Configure live providers in Convex

Set these in the same deployment’s **Environment Variables** panel. Live functions read them from Convex. A local `ASSEMBLYAI_API_KEY` is only useful for the optional demo audio generation script.

| Convex setting                                         | Purpose                                                                                                                                                        |
| ------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `ASSEMBLYAI_API_KEY`                                   | Live microphone transcription and French and Spanish voices                                                                                                    |
| `CLOUDFLARE_ACCOUNT_ID`, `CLOUDFLARE_API_TOKEN`        | [Workers AI access](https://developers.cloudflare.com/workers-ai/get-started/rest-api/) for translations and study guides. Set both for the live mic workflow. |
| `LIVEKIT_URL`, `LIVEKIT_API_KEY`, `LIVEKIT_API_SECRET` | Optional original English audio. Use a `wss://` URL and both credentials. Without them, English uses short WAV clips.                                          |
| `SUPERMEMORY_API_KEY`, `SERMON_NAMESPACE`              | Optional archive retrieval. Choose a dedicated namespace for the deployment.                                                                                   |
| `CLOUDFLARE_AI_MODEL`, `TTS_DELIVERY`                  | Optional overrides. Leave unset for the default model and streaming delivery.                                                                                  |

### Host access and production

Hosts use [WorkOS AuthKit](https://workos.com/docs/authkit/nextjs). Listeners, the sample and published guides remain public. Each account has its own dashboard at `/host`, creation form at `/host/new` and private service history and notes at `/host/archive`. A signed-in user can publish. There is no church membership restriction.

**Library** is the English host view of published sermons. **My archive** keeps private notes alongside past services. Share the read-only church page from Overview for visitors to browse in English, French or Spanish. Demo sermons start off. Enable them on Overview to include them in the same list and search on both pages across devices.

On first use, enter your church name. Each host account has one name. Listeners see it when joining, and it appears in the public library and study guide. Choose **Edit name** on the dashboard to change it for future services. Names are supplied by hosts and are not verified.

For production, use a separate WorkOS environment with HTTPS homepage, sign-out and callback URLs. Set the production Convex URL and four WorkOS frontend variables in your hosting environment with a fresh cookie secret. Configure both production client IDs and provider credentials on the production Convex deployment. Sync backend and frontend together between services. Legacy rooms without an owner cannot be resumed.

See the [church mixer setup and rehearsal guide](docs/mixer.md) for hardware routing and a PipeWire simulation.

### Rehearse on two phones

1. Open a configured HTTPS deployment on both phones. Use test content because finished guides are public.
2. On the first phone, choose **Host**, sign in, select **New service**, start the service and allow microphone access.
3. On the second, scan the QR code, put on headphones and select French or Spanish.
4. Say “Mark chapter two, verse five” in English. Check the captions, audio and Scripture link, then end the service and open **Library**.
5. For a catch-up check, speak several short sentences quickly and end immediately. Keep the host tab open until the final sends complete. Check that listeners hear the last translated sentence before the guide appears. Repeat in the other language. Live provider calls may incur charges.

## Credits

The five sample sermons adapt Charles Spurgeon’s [Mr. Fearing Comforted](https://www.spurgeon.org/sermons/mr-fearing-comforted), [Faith and Regeneration](https://www.spurgeon.org/sermons/faith-and-regeneration), [Abraham’s Prompt Obedience to the Call of God](https://www.spurgeon.org/sermons/abrahams-prompt-obedience-to-the-call-of-god), [A Plain Answer to an Important Enquiry](https://www.spurgeon.org/sermons/a-plain-answer-to-an-important-enquiry) and [How Faith Comes](https://www.spurgeon.org/sermons/how-faith-comes) in my own way, after learning and understanding them.
