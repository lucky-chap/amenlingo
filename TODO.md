# AmenLingo TODO

## Fastest path to the finish line

### Sunday, December 27, 2026 · Accra time (GMT)

- **By 6 AM** — Finish steps 1–4 and freeze features. Record any unresolved live test failures.
- **By noon** — Deploy, verify the live URL and public GitHub repository while signed out, and finish the demo, README and root `hackathon.md`.
- **By 3 PM** — Submit on [Build Break](https://buildbreak.sh/) and verify confirmation. Week 2 closes Monday, December 28 at 7:59 AM GMT.

### Work in priority order

1. **Stabilize audio** — Investigate reconnects and playback interruptions with a real microphone and two phones. Measure delay and check for gaps or repeats in English, French and Spanish. See the [audio checklist](#continuous-audio-streaming).
2. **Verify Supermemory** — Run two consecutive services with test content. Confirm the second retrieves excerpts from the first and Ask AI cites the correct sources from both.
3. **Protect sermon archives** — Verify private archive isolation with two real WorkOS accounts. Published guides remain public.
4. **Run final checks** — Run the automated tests, TypeScript checks, lint and production build. Walk through hosting and listening on mobile.
5. **Deploy and prepare the submission** — Verify the live URL, publish the [recorded demo](#recorded-demo) and finalize the README and Build Break log.

### Recorded demo

- [ ] Record a 60–90 second walkthrough of a real session. Briefly introduce the language barrier, start a sermon, then show live transcription, translation and Scripture detection on a listener’s phone.
- [ ] Replace `YOUR_VIDEO_ID` in the README with the YouTube walkthrough ID and verify playback while signed out.
- [ ] Replace the current `/demo` experience with a prominent video player, a custom thumbnail and a “Try it yourself” button below the video.
- [ ] Verify playback and the button on the deployed site while signed out on mobile and desktop.

## After the submission priorities

- [ ] **Optional browser language packs during onboarding** — Let hosts download French and Spanish translation packs during setup or skip and download them later.
- [ ] **Improve the UI** — Review host onboarding, live controls and the listener view for readability and ease of use on phones and desktops.

## Church feature roadmap

Check off each item when implemented and record verification in [the build log](hackathon.md).

### Connected study guides

- [x] Download multilingual study guides as PDFs and scope browsing, search and management to the church.
- [x] Check owner rename and delete with two signed-in development accounts using disposable services. Confirm removal from the public church page and shared links.

- [x] Create and end a connected room without a shared host code on Convex development.
- [x] Reopen a finished connected guide from Recent sermons and verify local note persistence with a simulated guide.
- [x] Verify live Supermemory indexing and retrieval across two services using test content.
- [x] Add WorkOS host sign-in and test private archive isolation with simulated accounts.
- [x] Sync WorkOS with Convex development, open both hosted forms and verify anonymous dashboard and archive requests are denied.
- [x] Verify the callback, dashboard, creation form and logout using an organization-approved sign-in method.
- [x] Verify private archive isolation with two real WorkOS accounts. Published guides remain public.

### Scripture and interpretation

[Human interpreter handoff is on hold](ROADMAP.md#on-hold).

- [x] Detect English Scripture references and same-chapter ranges in captions.
- [x] Show localized references, recent passages and expandable Bible text in the reader and demo.
- [ ] Rehearse with live preaching, delayed translations and bilingual listeners.
- [x] Let the pastor pin, replace or clear a passage for everyone.
- [x] Set service defaults and remember each listener’s Bible version per language.
- [ ] Verify shared pins and service defaults on separate live devices.
- [ ] Prototype [Scripture detection by meaning](#scripture-detection-by-meaning) with Supermemory as the next Scripture integration.
- [ ] Extend the per-service glossary with reusable church vocabulary, biblical names and optional sermon outline preparation.
- [ ] Evaluate AssemblyAI speech-to-speech for faithful interpretation.
- [ ] Evaluate Twi, Ga, Ewe, Hausa, Yoruba and Igbo with native speakers.

#### Scripture detection by meaning

**Demo goal** — A preacher quotes or paraphrases Scripture without naming the passage. Listeners see the matching passage in their preferred language and Bible version.

- [ ] **Supermemory first.** Index a public-domain Bible verse by verse with book, chapter, verse and edition metadata. Prototype [semantic search](https://supermemory.ai/docs) on recent finalized English captions. Start with prepared examples and review consent and retention before sending live speech.
- [ ] **AssemblyAI · high priority.** Test [keyterm prompting](https://www.assemblyai.com/docs/streaming/prompting-and-keyterms) for biblical names, books and spoken citations. Compare recognition with and without prompting.
- [ ] Keep explicit references on the local parser. Resolve “let’s go back to verse five” against a clear current chapter. Ask the host when context is ambiguous.
- [ ] Use Cloudflare Workers AI to check ambiguous matches and paraphrases against retrieved verses. Begin with host review. After live validation, automatically share high-confidence matches, ask the host about uncertain ones and suppress weak matches.
- [ ] Cache results per room in Convex and publish accepted references to the existing Scripture card. Preserve host pins and listener edition choices.
- [ ] Measure correct matches, missed verses, false positives and display delay in a live rehearsal. Include unrelated speech, similar verses, split captions and chapter changes.
- [ ] Consider Mastra only if coordinating search, verification and review becomes complex.

| Rehearsal cue                                                      | Expected result                |
| ------------------------------------------------------------------ | ------------------------------ |
| “John chapter three, verse sixteen”                                | John 3:16 via the local parser |
| “The Lord is my shepherd, I shall not want”                        | Psalm 23:1                     |
| “Faith comes by hearing”                                           | Romans 10:17                   |
| “Even when I walk through the darkest valley, I will fear nothing” | Psalm 23:4                     |
| “Let’s go back to verse five” after Psalm 23:4                     | Psalm 23:5                     |

### Church and service setup

- [x] Collect one editable church name per host account and show it to listeners and public guide readers.

- [ ] Add church branding, a reusable join link and a permanent QR code.
- [ ] Show the service name, sermon title, preacher and theme passage.
- [ ] Add worship, prayer, Scripture, sermon, announcement and offering modes with host controls.
- [ ] Support prepared lyrics, event details and church-provided giving information.

### Personal study and follow-up

- [ ] Extend temporary caption saves and text export with persistent private bookmarks, highlights and notes.
- [ ] Add church review and approval for recaps and tailored reflection questions alongside existing excerpts and host-selected teachings.
- [ ] Provide translated transcripts with consent and retention controls.

## Continuous audio streaming

- [x] Separate transcription recovery from English delivery, add host diagnostics and simulate outages and ordered playback.
- [ ] Reproduce the original reconnects on live devices. Compare Convex status with speech close codes and recovery timing. Check for duplicate turns or playback.
- [x] Add optional LiveKit WebRTC for English using the existing capture.
- [ ] Verify LiveKit Cloud audio and failover on separate devices.
- [x] Support experimental multipart streaming of AssemblyAI speech as it is generated for each finalized translation. Share one audio stream per language across French and Spanish listeners. Keep captions synchronized with playback.
- [x] Keep Convex Cloud for rooms, permissions, captions and channel state. Retain clip playback as a fallback during testing.
- [ ] Test with a real microphone and two phones for 2–5 minutes. Measure speech-to-caption and speech-to-headphone delay at the start and end. Check reconnects, language switching, missing audio and return to live.
- [ ] Measure long French and Spanish turns by stage. Check the 1,200-character server translation limit, 12-second translation and 22-second synthesis timeouts and audio download times. Review the 640 ms silence limit and three-to-five-second finalization requests with bilingual listeners for Scripture quotations and negations. Check for gaps at the MP3 handoff on slow connections. Use the [narration timing instructions](docs/guide.md#check-narration-delay).
- [x] Simulate sequence-based catch-up beyond 24 turns, bounded audio retention and one translation retry.
- [ ] Rehearse catch-up on phones, resume playback after a page reload and offer transcript recovery after audio expiry.
- [x] Add Hear everything and Follow live with adaptive pitch-preserving playback and visible skip counts.
- [ ] Check both modes with bilingual listeners on phones. Evaluate comprehension, skipped turns and live translation retries. See [Listening modes](README.md#listening-modes).
- [ ] Warn before the host’s send queue fills. Save unsent captions locally and retry with their original turn IDs when connectivity returns.

## Explain in README

- [x] Explain the original Convex clip pipeline, why LiveKit carries the English microphone and where Convex still handles real-time delivery.

## Mixer rehearsal and audio setup

- [ ] Follow the [mixer guide](docs/mixer.md) to verify Chrome, live transcription and phone playback with PipeWire, then repeat with a physical mixer.
- [ ] Build the input picker, device-change handling, level warnings and development simulator described in the guide.
