# AmenLingo

**[View Video Demo](https://youtu.be/bBvg5xV-dH4)** · **[Live App](https://amenlingo.vercel.app/)**

My pastor once went to preach in a community where the people he’d come to meet didn’t understand English. We couldn’t find an interpreter. That day, he couldn’t preach to them and only the English-speaking congregants understood him.

I kept coming back to one question. **What good is a microphone if everyone can hear you and no one understands you?**

I built AmenLingo so someone in that congregation could take out their phone, choose a supported language and follow along from the first verse.

## One sermon, three languages

The pastor speaks in English. Three people sit in the same pew. One hears the pastor’s voice, another listens in French and the third reads Spanish captions. Each can switch languages without interrupting the others.

**[Try the interactive demo](https://amenlingo.vercel.app/demo)** · Choose one of two sample sermons and switch languages as you listen. No account or microphone needed.

## Features

### Follow the service on your phone

- **Join without an account.** Scan the QR code, open a shared link or enter the six-character service code.
- **Listen or read.** Hear the pastor in English or an AI voice in French or Spanish. Follow matching captions, switch to text only, adjust the font size or choose a light or dark theme. If translated audio drops out, try your browser’s voice.
- **Set your own pace.** Pause or tap **Back to live**. For French and Spanish, [**Hear everything**](#listening-modes) plays available audio in order, even as the service ends. **Follow live** can skip ahead and shows how many segments it skipped.
- **Open the Bible as you listen.** When the pastor says “Mark chapter two, verse five,” tap the reference to read it. Choose a Bible version for each language, revisit earlier passages and save captions in the current tab.

### Run a service from the host dashboard

- **Prepare the room.** Sign in, name your church and title the service. Test the microphone locally or connect a [church mixer](docs/mixer.md). Add up to 30 glossary entries to guide French and Spanish translations of names and church terms.
- **Go live.** Share the QR code or listener link. Speak into one microphone or type captions with optional manual translations. Monitor connection status, audio delays and approximate listener counts by language.
- **Review a caption.** Hold a line on your screen while listeners keep receiving new ones. Supply a missing translation by hand or mark up to five key teachings for the guide.
- **Manage your services.** Resume from another device, share your church’s read-only library and keep private notes in **My archive**. Owners can rename or delete sermons and retry incomplete studies.

### Revisit the message after church

When the service ends, AmenLingo publishes a searchable transcript with available translations and Scripture references. The AI study guide explains the central teaching, traces the speaker’s reasoning and examples, and offers discussion questions and a practice for the week. You can read the transcript while the guide is being written.

| What you want to do | Where to start |
| --- | --- |
| “I remember a phrase, but which Sunday was it?” | **Search all sermons** in English, French or Spanish, or search within one transcript. Open a highlighted match, read the surrounding lines and switch languages. |
| “Where else did we hear about faith?” | **Connections** pairs excerpts from different Sundays. Explore the topic map, shared Scripture and each sermon’s suggested practice. |
| “How does this build on last week’s message?” | **Ask AI** draws on the current sermon and up to three earlier ones. Ask a follow-up or open a citation to check the source. |
| “Can I take this to my small group?” | Share the guide link or **Download PDF** in your language. The PDF includes captions saved in this tab. Personal study notes stay in your browser. |

**Try the library.** Sign in and search **Library** for _faith_. Five demo sermons are included by default. Open **Connections** to compare two Sundays.

> [!IMPORTANT]
> Get permission before hosting. Published guides and transcripts are public. Check AI translations and study material against the original sermon and Scripture.

## How we used the Build Break partners

- **Convex** delivers live captions and translated audio to everyone on the same channel. After church, you can search the transcripts in all three languages.
- **WorkOS** lets hosts sign in to manage services and keep private notes while listeners join with a QR code.
- **AssemblyAI** transcribes the pastor’s English live. Once Cloudflare Workers AI translates each line, AssemblyAI reads it aloud in French and Spanish.
- **Supermemory** helps listeners find related teachings in earlier sermons, even when the pastor uses different words.
- **Sentry**, when enabled, helps us trace microphone, caption and playback failures without sending sermon text or room codes.

## Quick navigation

- [Join a service](#follow-the-service-on-your-phone)
- [Host a service](#run-a-service-from-the-host-dashboard)
- [Explore the study guide](#revisit-the-message-after-church)
- [Choose a listening mode](#listening-modes)
- [Architecture](#architecture)
- [Why LiveKit over Convex](#why-we-added-livekit-over-convex-for-the-english-microphone)
- [Setup](#run-it-yourself)
- [Convex and WorkOS](#1-connect-convex-and-workos)
- [Local environment](#2-check-the-local-environment)
- [Live providers](#3-configure-live-providers-in-convex)
- [Host access](#host-access-and-production)
- [Mixer setup](docs/mixer.md)
- [Two-phone rehearsal](#rehearse-on-two-phones)
- [Full guide](docs/guide.md)
- [Build log](hackathon.md)

## Listening modes

Five seconds of preaching can take six seconds to say in translation. That adds a minute of delay in five minutes. **Hear everything** is the default because skipping a sentence can change the meaning of a sermon. For a shared response or an instruction to stand, **Follow live** helps listeners stay with the congregation.

| French and Spanish audio  | Hear everything              | Follow live                                                                                                                             |
| ------------------------- | ---------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| On the phone              | Tout écouter · Escuchar todo | Suivre le direct · Seguir en vivo                                                                                                       |
| Up to 6 seconds behind    | Normal speed                 | Normal speed                                                                                                                            |
| Over 6 seconds behind     | 1.05×                        | 1.10×                                                                                                                                   |
| 15 seconds or more behind | 1.10×                        | 1.15×                                                                                                                                   |
| Automatic skipping        | Never                        | Can jump to the newest ready turn when it is over 30 seconds ahead of the next queued turn. The player shows how many turns it skipped. |

Each phone makes its own choice. The player compares capture times, shortens pauses and uses pitch-preserving time compression for new audio. Changing modes leaves speech already playing intact. **Back to live** skips ahead manually in either mode. The English microphone and live French interpreter stay at normal speed.

**When the service ends**, keep the listener tab open to finish available French or Spanish audio before the study guide opens. By default, translated audio stays available for 10 minutes after the service or until the room expires, whichever comes first.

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

### Why we added LiveKit over Convex for the English microphone

We used Convex for real-time delivery from the start. Our [first audio pipeline](https://github.com/lucky-chap/sermon-bridge/commit/5959a3123fa1022068fe63b3dbb2608d427b0844) sent roughly one second of English audio at a time. Each clip had to be recorded, uploaded and stored before a listener could fetch, decode and play it. A fast subscription update could tell a phone that a clip was ready, but the phone still had to get the audio.

In a [December 23 rehearsal](hackathon.md#2026-12-23---5959a31), two Chromium sessions used a synthetic microphone and Convex Cloud development. We held upload acknowledgments for 4.4 seconds. All 13 clips reached Web Audio, yet the delay from capture to scheduled playback grew from **5.97 to 16.29 seconds**. This measured a deliberately stalled clip pipeline. We did not measure physical headphone delay or compare the two transports head to head.

We [added LiveKit](https://github.com/lucky-chap/sermon-bridge/commit/a64d2b80f9d40c53fe40adbe721c8ba9dac3bd13) so the original microphone track can travel continuously over WebRTC ++_**without waiting for file uploads or transcription**_++. Convex authorizes access and still carries English WAV clips if the host cannot use the relay.

**Convex still runs the real-time service.** It synchronizes captions, Scripture, room state and audio availability. A Spanish phrase can finish generating before the previous one. Sequence numbers let each phone play them in order, pause independently and follow the matching text. Moving those clips to a different transport alone would leave the time spent recognizing, translating and speaking each phrase unchanged.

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
| `AUDIO_GRACE_MINUTES`                                  | Optional translated audio retention after the host ends a service. Defaults to 10 minutes, clamped to 2–60 minutes. Room expiry takes precedence.              |
| `LIVEKIT_URL`, `LIVEKIT_API_KEY`, `LIVEKIT_API_SECRET` | Optional original English audio. Use a `wss://` URL and both credentials. Without them, English uses short WAV clips.                                          |
| `SUPERMEMORY_API_KEY`, `SERMON_NAMESPACE`              | Optional archive retrieval. Choose a dedicated namespace for the deployment.                                                                                   |
| `CLOUDFLARE_AI_MODEL`, `TTS_DELIVERY`                  | Optional overrides. Leave unset for the default model and streaming delivery.                                                                                  |

### Host access and production

Hosts use [WorkOS AuthKit](https://workos.com/docs/authkit/nextjs). Listeners, the sample and published guides remain public. Each account has its own dashboard at `/host`, creation form at `/host/new` and private service history and notes at `/host/archive`. A signed-in user can publish. There is no church membership restriction.

**Library** is the English host view of published sermons. **My archive** keeps private notes alongside past services. Share the read-only church page from Overview for visitors to browse in English, French or Spanish. Five labeled demo sermons appear by default. Turn off **Show demo sermons** on **Overview** to hide them from both libraries, search and Connections. The setting follows your church across devices.

For each language, AmenLingo asks Workers AI for a study with five required fields using JSON Schema. It checks every section before saving and retries missing languages once using a numbered list.

If a study is incomplete, open **Host → Library** and select **Retry study** on the sermon. Only the owner can restart writing. AmenLingo keeps completed languages and the original transcript available on the same link.

On first use, enter your church name. Each host account has one name. Listeners see it when joining, and it appears in the public library and study guide. Choose **Edit name** on the dashboard to change it for future services. Names are supplied by hosts and are not verified.

For production, use a separate WorkOS environment with HTTPS homepage, sign-out and callback URLs. Set the production Convex URL and four WorkOS frontend variables in your hosting environment with a fresh cookie secret. Configure both production client IDs and provider credentials on the production Convex deployment. Sync backend and frontend together between services. Legacy rooms without an owner cannot be resumed.

See the [church mixer setup and rehearsal guide](docs/mixer.md) for hardware routing and a PipeWire simulation.

### Rehearse on two phones

1. Open a configured HTTPS deployment on both phones. Use test content because finished guides are public.
2. On the first phone, choose **Host**, sign in, select **New service**, start the service and allow microphone access.
3. On the second, scan the QR code, put on headphones and select French or Spanish.
4. Say “Mark chapter two, verse five” in English. Check the captions, audio and Scripture link, then end the service and open **Library**.
5. For a catch-up check, speak several short sentences quickly and end immediately. Keep the host tab open until the final sends complete. Check that listeners hear the last translated sentence before the guide appears. Repeat in the other language. Live provider calls may incur charges.
6. Pause translated playback while the host speaks for at least 45 seconds. Resume in **Hear everything** and check the order. Repeat in **Follow live** and check the skip count. Confirm that playback returns to normal speed near live.

## Credits

The five sample sermons adapt Charles Spurgeon’s [Mr. Fearing Comforted](https://www.spurgeon.org/sermons/mr-fearing-comforted), [Faith and Regeneration](https://www.spurgeon.org/sermons/faith-and-regeneration), [Abraham’s Prompt Obedience to the Call of God](https://www.spurgeon.org/sermons/abrahams-prompt-obedience-to-the-call-of-god), [A Plain Answer to an Important Enquiry](https://www.spurgeon.org/sermons/a-plain-answer-to-an-important-enquiry) and [How Faith Comes](https://www.spurgeon.org/sermons/how-faith-comes) in my own way, after learning and understanding them.
