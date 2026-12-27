# AmenLingo changelog

## 2026-12-27

- Request five named study fields with JSON Schema and validate them before saving. Retry missing languages with five numbered sections, retaining support for complete arrays with extra trailing punctuation on retry. Let the sermon owner retry an incomplete study from **Host → Library** without replacing completed languages or changing the public link.
- Verified recovery of a failed guide on the live site using Convex development. All three languages displayed their studies on the original link.
- Explain how each Build Break partner helps hosts and listeners before the README navigation.

- Add Hear everything and Follow live to French and Spanish AI speech. Adjust speed independently on each phone and show skipped turns in Follow live. Add README navigation and a listening mode comparison.

- Recover missed French and Spanish turns and matching captions beyond the 24-turn window in an open player. Keep translated audio through the service and a configurable grace period. Retry temporary translation failures once and ignore stale results.

- Document the original Convex audio path, the move to LiveKit for English, and proposed improvements for listeners who fall behind.

- Wait for final microphone turns and queued caption sends on shutdown. Finish accepted French and Spanish audio jobs and keep the listener player open during catch-up. Update guide excerpts with late translations.
- Use the rose church icon on public libraries. Expand local environment, Convex, WorkOS and provider setup instructions.

- Save demo visibility per church, off by default. Include enabled samples in each library’s list and search. Keep Library navigation and English management controls in the host dashboard. Public church pages retain their language selector.

- Replace the global sermon list with shareable, read-only church libraries. Restrict rename and confirmed deletion to the owner. Scope search, related services and AI retrieval by church.
- Replace plain text study guide downloads with paginated multilingual PDFs generated on the device.

- Default the public library to English, move language selection above the heading and localize the introduction and status messages in English, French and Spanish.

- Ask hosts for a church name once. Display it in live services, the library and public guides. Renaming affects future services only.

- Use the WorkOS environment issuer and signing keys for Convex verification. Require the AmenLingo application ID for host access. Show a dashboard skeleton with live sign-in, connection, access and service-loading messages.

- Connect WorkOS to Convex development. Verified hosted sign-in and registration pages and anonymous access denial. Organization policy prevented the test user from signing in with a password.

- Add WorkOS host accounts, a live service dashboard with cross-device resume, and a private archive with notes. Keep published guides public. Move the browser’s library demo setting to the dashboard.
- Document church mixer routing and the PipeWire rehearsal in [the mixer guide](docs/mixer.md).

- Rename the app to AmenLingo, widen the homepage and remove its library links and inline headline logo. Replace the sample link in the hero with underlined Host and Join links.

- Add an interactive homepage preview with multilingual captions, recorded audio and a waveform. Show the midweek study overview directly below the hero, followed by Join and Host.

- Show localized sermon titles in the reader, library, study guides, search and comparisons. Prepare sample translations and request French and Spanish titles for new hosted services when Workers AI is configured.

- Remove the standalone Convex launcher and custom Next.js output directory. Document local frontend settings and cloud provider configuration separately.

- Shorten the README and move the service guide and verification history into `docs/`.

- Show loading placeholders for Recent and the study guide, with multilingual progress indicators for search, pagination, transcripts and Scripture.

- Merge samples and recorded sermons into a chronological Recent library with Hide demo and Reveal demo in English, French and Spanish. Let visible samples appear in related comparisons. Add an editable preaching script and a large-print PDF.

- Use the sample Sunday dates for older faith guides in Recent, direct links and search while the collection refreshes.

- Present Obed’s simulated five-Sunday faith series with contemporary illustrations, recent sample dates and source credits collected in the README. Preserve existing guide links and refresh search and Supermemory indexing.

- Add five shared multilingual faith studies to Recent with original sermon links, searchable passages, comparisons and isolated Supermemory indexing. Only the sermon cards display the Demo label. Readers can hide or restore the collection on this browser.
- Remove Find in this guide and the outdated transcript warning. Related sermons now shows linked titles only.

- Match published guides in both directions. Show dates and shared topics or passages in Related sermons and keep comparison excerpts inside Connections.

- Retain full published transcripts and available translations for new services. Add multilingual library search, linked passages, a topic map and context from earlier sermons in Ask AI.
- Start a durable Convex Workflow for study writing, checkpoint long transcripts, retry missing languages and send multilingual sections to Supermemory when configured.

- Link related public guides and expand archive-only excerpts. Replace the Search tab with Find in this guide and label the Scripture panel Reference Scripture.

- Buffer brief speech upload stalls before reconnecting and request earlier finals during long phrases.
- Show service checks and queue counts on a grey panel. Let hosts hold a numbered caption while publishing continues.

## 2026-12-26

- Move Start to the top of the host card, show connection progress and gate startup on room and provider configuration. Use Cloudflare for automatic translation and remove host Scripture settings.
- Open the listener, demo and public guide in French. Add headphone guidance, sermon excerpts, practical study previews, editable AI questions, relevant source selection and paired excerpts in Connections.

- Document the reported live audio feedback loop and how to stop it.

- Use the hero waveform tile as the header logo and favicon. Play bundled multilingual MP3 narration for both sample sermons with browser speech as fallback.

- Give hosting and joining equal space on the home page, add fixed navigation and reduced-motion support, and compare linked teachings and applications side by side.

- Publish new guides automatically in a public Convex library that outlives rooms. Remove guide opt-ins and browser save, forget and clear controls. Preserve private browser notes.
- Add multilingual sermon-based studies, Scripture tabs, linked passages and themes, and automatic Supermemory question searches. Refresh the home, library and guide layouts.

- Resolve scripture follow-ups with validated GetBible text, include the previous exchange and offer opt-in Supermemory searches for each question.

- Add a temporary Ask AI chat thread and a guided study preview with a full-page reader for longer studies.

- Hide the live reading and playback card when a service ends.

- Show the finished guide only in the guest view, split study tools into tabs and list earlier sermons by title. Remove automatic highlights and the caption feed from the guide.

- Add Automatic, Cloudflare AI and On-device AI for live and typed captions. Automatic uses Workers AI for missing translations when configured.

- Number Ask AI sources to match the guide and allow a current-service answer without earlier matches.

- Replace Groq with Cloudflare Workers AI for connected guide answers and optional typed caption translation. Both use IBM Granite 4.0 H Micro by default.

- Keep English audio running during speech reconnects. Preserve the active microphone session and buffer up to ten seconds of unsent transcription audio.
- Add host audio diagnostics, capped LiveKit retries, offline download waiting and adaptive translated audio prefetching.

## 2026-12-25

- Open finished guides directly for hosts and add Recent sermons & notes on Home. Saved guides support browser-local notes.
- Preview three verses for chapter-only references and retain full explicit ranges.
- Removed the shared host code from service creation and connected guides. Each room still has a private host key.
- Removed interpreter handoff controls from service setup, the host dashboard and the demo.
- Added host opt-in for shared Supermemory retrieval and indexing, with rate-limited Groq answers grounded in current and earlier excerpts.
- Added multilingual companion search and optional browser storage for 20 study guides, with dated comparisons to earlier sermons and individual or bulk deletion.

- Added a solo French handoff rehearsal with an English sample pastor, optional local recording and playback, and a return to automatic French.

- Made French interpreter handoff visible on the host dashboard for existing rooms. Hosts can enable it mid-service. Missing provider settings now appear alongside disabled controls.

- Added an opt-in French interpreter rehearsal with one-use invitations, host approval, microphone confirmation and return to AI. Listener playback selects the assigned microphone and skips stale translated clips. Real LiveKit revocation and phone rehearsal are pending.

- Added a service glossary for browser and Groq translations, a local microphone test, approximate listener counts by language and translation and voice readiness timings.
- Added opt-in study guides with caption excerpts, host-selected teachings, reflection prompts, private tab saves and text download. Guide links expire with the service.
- Added study guide completion to the demo. Local verification now covers 207 tests and a host with two isolated Chromium listeners.

- Centered the join form and simplified navigation, host panels and language selection in both themes. Shorter caption panels bring Scripture closer to playback controls.

## 2026-12-24

- Start service now requires local French and Spanish translation packs. Installed packs load automatically. LiveKit starts with speech and retries after failure. Pause service keeps the room open.
- Added transcription state, bounded automatic recovery and host-only hints for invalid or incomplete Scripture. Groq is opt-in for typed captions when browser translation is unavailable.
- Verified 200 tests, both typechecks, lint, production build and a simulated Chromium rehearsal at 375 px.

- Fixed shared room type resolution in Convex and included the backend configuration in `npm run typecheck`.

- Restored browser detection for older Convex rooms and surfaced the latest reference on the host. Verified Genesis 2:3 in English and French with live GetBible responses and simulated room versions.

- Extended deterministic detection to cover abbreviations, selected recognition errors, lists, split numbers and contextual navigation. Added annotated transcript replay.
- Added reliable LiveKit Scripture announcements, Convex history for late joiners, host additions, corrections and dismissals. Current passages open automatically.
- Restricted the reader to seven GetBible modules marked public domain and documented source metadata, defaults and numbering checks in README.md.
- Verified 194 tests, typechecking, lint, production build and the demo in Chromium with live GetBible. Live preaching and multi-device delivery remain unverified.

- Prefer installed host language packs independently before calling Groq and clarify the French rate limit warning.
- Recognize spoken chapter and verse pairs and immediate verse follow-ups. Keep up to 64 earlier citations and show references even when translated captions are missing.

- Added nine Bible versions with local preferences and host-controlled service defaults. Hosts can pin a passage even before the first caption.
- Added playback-aware Scripture detection, localized reference history and on-demand passage reading in the live reader and demo.
- Added a church feature checklist to [TODO.md](TODO.md).

## 2026-12-23 — V2 working tree

- Filtered common non-speech results and translation requests for missing input. Added translation overload recovery, tied playback warnings to the playing turn and required sustained audio for the recognition warning.
- Added translation failure categories under Last sent and localized limit warnings for listeners.
- Hosts can repair the latest failed translation with browser or manual input. The listener can play the repaired audio once.

- Added optional LiveKit WebRTC for English. The host shares the existing capture and falls back to Convex WAV uploads if the relay fails. The host shows configuration, connection, publication and fallback states. The English listener sees the microphone source above playback controls. Mobile-width Chromium tests simulated LiveKit. LiveKit Cloud playback remains untested.
- Replaced browser recognition with a single 16 kHz mono capture, scoped AssemblyAI streaming tokens and host-only interim text. Final turn IDs survive eviction from the reader. Typed captions, manual and host-browser translation, the sample and QR join remain.
- Added optional shared Groq translations and AssemblyAI TTS in French and Spanish. Convex claims work once, commits text before synthesis, limits retries and stores ordered audio files. The English fallback uses the same mic frames in short WAV clips. Its burst allowance increased from five to eight uploads while keeping the sustained limit.
- Added localized headphone controls, buffering, delay and gap feedback, pause, jump to live, explicit browser voice fallback and cancellation on language changes. Sentry receives sanitized categories when enabled.
- Added optional room creation protection, a 30-minute provider window, inactivity shutdown, throttling and two-minute audio expiry. The six-hour room cleanup removes associated files and turn receipts.
- The host now identifies the connected backend and its speech and translation settings. The sample sermon starts narration automatically when permitted and advances captions when each spoken line finishes.
- Buffered English uploads during brief stalls, separated audio warnings from microphone errors and added bounded parallel downloads with ordered playback. A synthetic Convex Cloud development test delayed host acknowledgments by 4.4 seconds. All 13 clips reached Web Audio in the final run. Delay grew from 5.97 s to 16.29 s. Another run had six download timeouts.
- French and Spanish captions stay in the selected language while translations arrive. Translated audio has a longer download timeout and gap warnings clear after playback recovers.
- Added microphone input checks and extra time for queued uploads on normal stops. Ending a service stops capture immediately and discards late uploads from the authorized host.
- Live rooms try to start headphones on join. French and Spanish share progress through completed turns. Captions follow the playing translation. Expanded server translations can reach 1,200 characters and voice requests have 22 seconds. The listener distinguishes missing translations from voice failures.
- Shortened the maximum silence to 640 ms and requested earlier finals for long speech. Browser translation can overlap the previous caption’s acknowledgment. The reader shows the newest translation above the caption being spoken when audio trails behind.
- French and Spanish now start with the opening of a streamed 48 kbps MP3 through Convex. The player continues from the same point in the shared file. Buffered MP3 and experimental multipart WAV delivery remain available. In a synthetic Chromium fixture, Web Audio scheduled the opening at 143 ms versus 667 ms waiting for the file. This excludes real recognition, translation, synthesis and network time.
- All 76 automated tests, typechecking, lint and production build passed. The no-key sample workflow passed against local Convex. A separate 128.5-second simulated browser run published 25 turns despite duplicate finals and a forced reconnect. First captions appeared in 5.03–5.07 s. First scheduled audio was 0.99 s in English and 5.15 s in French and Spanish, measured from the first test PCM frame with five-second simulated turns.
- Physical devices, real provider latency, translation fidelity and Sentry delivery remain unverified. See [test conditions and configuration](docs/verification.md). No release or deployment was made.

## 2026-12-23 — V1 local prototype

AmenLingo lets a congregation follow one English sermon in English, French or Spanish. **Convex delivers live captions. Each listener’s browser can read them aloud.** V1 does not broadcast the preacher’s microphone audio.

### What works

- **Host a service.** Create a room, share a six-character code, link or QR code, and publish typed captions or finalized phrases from browser speech recognition. A private key in the host tab controls publishing and closing.
- **Translate once for the room.** Hosts can enter translations or enable the browser’s on-device Translator API. Manual translations take priority. If a translation is missing, the reader labels the English fallback and skips speech for that line in the selected language.
- **Follow along.** Listeners can switch languages, adjust text size, review recent captions and turn speech on or off independently. The sample sermon includes seven prepared lines in all three languages and works without Convex.
- **Manage room data.** Convex keeps the latest 24 captions, limits room creation and caption bursts, and schedules deletion six hours after creation. Ending a service stops new captions immediately.

### Verification

| Area | Result |
| --- | --- |
| Local Convex | Two browser sessions verified joining, receiving captions, switching languages, reloading the host tab and ending the service. |
| Convex Cloud | The development client connected. The full room workflow was verified locally only. |
| Speech and automatic translation | Simulated browser APIs verified ordering, language switching and fallback. A real microphone, installed voices and translation models still need a device test. |
| Engineering checks | Ten automated tests, typechecking, lint and the production build passed. |
| Monitoring | Optional Sentry reporting is wired into the error screen. Live delivery remains unverified. |

### V1 proposal for V2

Start with a proof of concept that streams the preacher’s original audio to a second device. Then add shared French and Spanish audio tracks alongside the captions. Measure the delay from a spoken phrase to headphone playback and review translation quality with bilingual listeners.

See the [setup and walkthrough](README.md) and [Build Break evidence](hackathon.md).
