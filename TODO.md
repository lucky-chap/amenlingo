# SermonBridge TODO

## Next priority — continuous audio streaming

- [ ] Diagnose repeated WebSocket reconnects. Identify whether Convex, AssemblyAI or both disconnect. Record sanitized close codes and timing, then verify recovery without duplicate turns or playback.
- [x] Add optional LiveKit WebRTC for English using the existing capture.
- [ ] Verify LiveKit Cloud audio and failover on separate devices.
- [x] Support experimental multipart streaming of AssemblyAI speech as it is generated for each finalized translation. Share one audio stream per language across French and Spanish listeners. Keep captions synchronized with playback.
- [x] Keep Convex Cloud for rooms, permissions, captions and channel state. Retain clip playback as a fallback during testing.
- [ ] Test with a real microphone and two phones for 2–5 minutes. Measure speech-to-caption and speech-to-headphone delay at the start and end. Check reconnects, language switching, missing audio and return to live.
- [ ] Measure long French and Spanish turns by stage. Check the 1,200-character server translation limit, 12-second translation and 22-second synthesis timeouts and audio download times. Review the 640 ms silence limit and three-to-five-second finalization requests with bilingual listeners for Scripture quotations and negations. Check for gaps at the MP3 handoff on slow connections. Use the local narration timings in README.md.
