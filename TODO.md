# SermonBridge TODO

## Church feature roadmap

Check off each item when implemented and record verification in [the build log](hackathon.md).

### Scripture and interpretation

- [x] Detect English Scripture references and same-chapter ranges in captions.
- [x] Show localized references, recent passages and expandable Bible text in the reader and demo.
- [ ] Rehearse with live preaching, delayed translations and bilingual listeners.
- [x] Let the pastor pin, replace or clear a passage for everyone.
- [x] Set service defaults and remember each listener’s Bible version per language.
- [ ] Verify shared pins and service defaults on separate live devices.
- [ ] Prototype [Scripture detection by meaning](#scripture-detection-by-meaning) with Supermemory as the next Scripture integration.
- [ ] Add church vocabulary, biblical names and optional sermon outline preparation.
- [ ] Evaluate AssemblyAI speech-to-speech for faithful interpretation.
- [ ] Evaluate Twi, Ga, Ewe, Hausa, Yoruba and Igbo with native speakers.

#### Scripture detection by meaning

**Demo goal** — A preacher quotes or paraphrases Scripture without naming the passage. Listeners see the matching passage in their preferred language and Bible version.

- [ ] **Supermemory first.** Index a public-domain Bible verse by verse with book, chapter, verse and edition metadata. Prototype [semantic search](https://supermemory.ai/docs) on recent finalized English captions. Start with prepared examples and review consent and retention before sending live speech.
- [ ] **AssemblyAI · high priority.** Test [keyterm prompting](https://www.assemblyai.com/docs/streaming/prompting-and-keyterms) for biblical names, books and spoken citations. Compare recognition with and without prompting.
- [ ] Keep explicit references on the local parser. Resolve “let’s go back to verse five” against a clear current chapter. Ask the host when context is ambiguous.
- [ ] Use Groq to check ambiguous matches and paraphrases against retrieved verses. Begin with host review. After live validation, automatically share high-confidence matches, ask the host about uncertain ones and suppress weak matches.
- [ ] Cache results per room in Convex and publish accepted references to the existing Scripture card. Preserve host pins and listener edition choices.
- [ ] Measure correct matches, missed verses, false positives and display delay in a live rehearsal. Include unrelated speech, similar verses, split captions and chapter changes.
- [ ] Consider Mastra only if coordinating search, verification and review becomes complex.

| Rehearsal cue | Expected result |
| --- | --- |
| “John chapter three, verse sixteen” | John 3:16 via the local parser |
| “The Lord is my shepherd, I shall not want” | Psalm 23:1 |
| “Faith comes by hearing” | Romans 10:17 |
| “Even when I walk through the darkest valley, I will fear nothing” | Psalm 23:4 |
| “Let’s go back to verse five” after Psalm 23:4 | Psalm 23:5 |

### Church and service setup

- [ ] Add church branding, a reusable join link and a permanent QR code.
- [ ] Show the service name, sermon title, preacher and theme passage.
- [ ] Add worship, prayer, Scripture, sermon, announcement and offering modes with host controls.
- [ ] Support prepared lyrics, event details and church-provided giving information.

### Personal study and follow-up

- [ ] Add private bookmarks, highlights, notes and export.
- [ ] Offer church-approved recaps, references, key points and reflection questions.
- [ ] Provide translated transcripts with consent and retention controls.

## Next priority — continuous audio streaming

- [ ] Diagnose repeated WebSocket reconnects. Identify whether Convex, AssemblyAI or both disconnect. Record sanitized close codes and timing, then verify recovery without duplicate turns or playback.
- [x] Add optional LiveKit WebRTC for English using the existing capture.
- [ ] Verify LiveKit Cloud audio and failover on separate devices.
- [x] Support experimental multipart streaming of AssemblyAI speech as it is generated for each finalized translation. Share one audio stream per language across French and Spanish listeners. Keep captions synchronized with playback.
- [x] Keep Convex Cloud for rooms, permissions, captions and channel state. Retain clip playback as a fallback during testing.
- [ ] Test with a real microphone and two phones for 2–5 minutes. Measure speech-to-caption and speech-to-headphone delay at the start and end. Check reconnects, language switching, missing audio and return to live.
- [ ] Measure long French and Spanish turns by stage. Check the 1,200-character server translation limit, 12-second translation and 22-second synthesis timeouts and audio download times. Review the 640 ms silence limit and three-to-five-second finalization requests with bilingual listeners for Scripture quotations and negations. Check for gaps at the MP3 handoff on slow connections. Use the local narration timings in README.md.
