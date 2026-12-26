# Human interpreter handoff

**Status — On hold.** French pilot implemented behind a per-service switch for private rehearsals. Real LiveKit revocation and phone audio are unverified. Add Spanish after the French rehearsal passes. English stays with the pastor. Scripture Phase 2 remains deferred.

## Sunday workflow

1. The host chooses **Enable handoff** under **Interpreter handoff · French**, starts LiveKit and creates a single-use French invite. The interpreter opens it on a separate device, puts on headphones, listens to the English feed and tests the microphone locally.
2. The interpreter taps **Ready**. The microphone stays private. The host sees **Interpreter ready**. The interpreter can withdraw at any time.
3. At a sentence boundary, the host taps **Request takeover**. The interpreter sees **Go live in French** with a clear broadcast warning. Only after confirmation can the microphone publish. Keep AI audible until the selected live track is playing through the listener’s audio graph, with the new track initially muted.
4. The listener stays in French. Show **Interprète en direct** when the switch actually succeeds. Captions, Scripture, bookmarks and guides continue to use the pastor’s English speech and its automatic translations. Captions may differ from the interpreter’s wording.
5. Either operator can return the channel to AI. A dropped interpreter, lost microphone or expired connection also triggers fallback. A returning interpreter must get fresh approval. Ending the service stops every source.

Keep the host controls on one row per language inside a collapsed section. Show the current source, readiness and one primary action. Give the interpreter a persistent live indicator and a prominent **Stop interpreting** button. Never ask listeners to rejoin.

## Implementation order

### 1. Prove the audio switch first · 0.5–1 day

- [x] Use two distinguishable synthetic audio tracks and queued AI clips. Exercise AI → human → AI in a browser simulation.
- [x] In `lib/live-audio.ts`, replace blanket audio subscription with explicit participant and track selection. Ignore unrelated track events and stale callbacks. Keep pastor-only Scripture packets working.
- [x] In `components/channel.tsx` and `lib/player.ts`, use one audible output per listener. Prepare the replacement silently, invalidate old scheduled audio and downloads, then switch. Preserve pause, mute, captions-only and explicit browser voice choices.
- [x] Record the current caption sequence at cutover. On return, discard stale clips and resume at the first fresh turn. Show waiting status if it is unavailable. A short gap or skipped words are possible because AI and human audio have different delays. Test this before promising seamless transitions.

### 2. Authorize one interpreter per language · 1–2 days

- [x] Store private assignment and invite records in Convex scoped to room, current microphone stream and language. Use a random single-use invite, five-minute expiry, server-side digest, atomic redemption, rate limits and host revocation. Keep secrets out of public room queries, logs and URL query strings. Use a URL fragment and clear it when the page loads.
- [x] Separate the interpreter credential from the host key. Only the host can invite, approve or revoke. The assigned interpreter can accept, decline and stop only their own channel. Listeners remain subscribe-only. Consider WorkOS for recurring volunteers after the pilot.
- [x] Extend `convex/audio.ts` and `convex/livekit.ts` with a separate interpreter authorization path. Derive identity and language on the server. Permit English monitoring, then microphone publication only after approval and interpreter consent. Deny data publication. Never reuse the pastor identity or expose host controls.
- [ ] Prove server-side removal and prevention of re-entry with a previously minted token before piloting. Token expiry alone cannot stop an active publisher. If immediate revocation cannot be demonstrated, keep the pilot in a private test room.
- [x] Publish only routing state to listeners. Track the source, assigned participant identity and a unique assignment ID per takeover. Check stream and assignment ID on every transition. Handle simultaneous clicks, late callbacks and duplicate requests atomically.

### 3. Ship the French workflow and recovery · 1–2 days

- [x] Add the host row in `components/publisher.tsx` and a dedicated interpreter page. Reuse the local microphone check. Require a working English monitor and headphones for rehearsal. Do not publish during readiness checks.
- [x] Keep English transcription, translation and AssemblyAI voice generation running throughout the pilot. This preserves fresh fallback audio and costs the same synthesis usage as AI-only operation, plus interpreter media time.
- [x] Start with a 15-second takeover timeout, a heartbeat every 3 seconds and a 10-second lease. Use a scheduled Convex expiry check guarded by assignment ID and last heartbeat. Detect track loss locally without waiting for the lease. Silence alone is normal during prayer and pauses.
- [x] A single listener’s failed subscription should restore AI locally. Interpreter loss should restore AI for everyone on that language. If AI audio is unavailable, preserve captions and offer browser voice. Never switch a muted listener to audible playback.
- [ ] On host pause, service end, stream change or expiry, invalidate pending requests, revoke publishing and release microphone tracks. A resumed service starts on AI. Add a host switch to disable handoff for the rest of the service.

### 4. Rehearse and expand to Spanish · 2–5 days

- [ ] Run automated Convex authorization and concurrency tests, player tests with delayed clips, and browser tests with a host, interpreter and two listeners. Include a late join, language switch, background tab, expired invite and disconnect during takeover.
- [ ] Rehearse with a consenting speaker, bilingual interpreter and separate iOS and Android listeners on headphones. Test Wi-Fi loss, microphone unplug, revoked access, return to AI and a second takeover. Repeat with French and Spanish active simultaneously.
- [ ] Use Sentry only for failure categories and timings. Keep audio, captions, names, credentials and room codes out of telemetry. Record simulated and live results separately in the build log.

## Evidence so far

Convex simulations cover the host and interpreter roles, invite and request expiry, publication order and revocation of app access. The LiveKit SDK verified locally signed grants. Mocked track events covered unrelated disconnects and pastor-only Scripture packets. Chromium switched between a 440 Hz clip and an 880 Hz stream ten times. Each measurement 160 ms after a switch detected the intended tone alone. This check cannot resolve shorter overlaps, gaps or speech alignment.

The next rehearsal must verify server removal with a real LiveKit session, including attempted re-entry, then test real speech with two listeners. Do not use this pilot for a public service until those checks pass.

## Pilot acceptance criteria

| Check | Proposed target |
| --- | --- |
| Normal takeover | No overlapping voices or old clip replay across 10 switches. Measure the gap and missed words at each switch. |
| Listener recovery | Restore AI within 3 seconds of detected track loss when a fresh clip is ready. Measure time to the next playable clip separately. |
| Room recovery | Abandoned assignment clears within 12 seconds of the last heartbeat under normal connectivity. |
| Isolation | French takeover leaves English, Spanish and Scripture delivery unchanged. No private test audio reaches listeners. |
| Access | Wrong-language, reused, revoked and expired credentials cannot publish. Ended services release all microphones. |
| Accessibility | Pause, mute, captions-only, browser voice and text size survive source changes. |

**Estimate** — One engineer, existing LiveKit setup and available rehearsal devices. Allow 2–4 working days for a controlled French demonstration and roughly 5–10 working days total for a rehearsed bilingual pilot. The estimates overlap. Scope excludes permanent volunteer accounts, interpreter recording, transcription of the interpreter and automated alignment of human speech with delayed AI audio.
