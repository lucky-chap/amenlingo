# SermonBridge changelog

## 2026-12-23 — V2 working tree

- Replaced browser recognition with a single 16 kHz mono capture, scoped AssemblyAI streaming tokens and host-only interim text. Final turn IDs survive eviction from the reader. Typed captions, manual and host-browser translation, the sample and QR join remain.
- Added optional shared Groq translations and AssemblyAI TTS in French and Spanish. Convex claims work once, commits text before synthesis, limits retries and stores ordered audio files. English uses the same mic frames in short WAV clips.
- Added localized headphone controls, buffering, delay and gap feedback, pause, jump to live, explicit browser voice fallback and cancellation on language changes. Sentry receives sanitized categories when enabled.
- Added optional room creation protection, a 30-minute provider window, inactivity shutdown, throttling and two-minute audio expiry. The six-hour room cleanup removes associated files and turn receipts.
- All 24 automated tests, typechecking, lint and production build passed. The no-key sample workflow passed against local Convex. A separate 128.5-second simulated browser run published 25 turns despite duplicate finals and a forced reconnect. First captions appeared in 5.03–5.07 s. First scheduled audio was 0.99 s in English and 5.15 s in French and Spanish, measured from the first test PCM frame with five-second simulated turns.
- Physical devices, real provider latency, translation fidelity and Sentry delivery remain unverified. See [test conditions and configuration](README.md#verification). No release or deployment was made.

## 2026-12-23 — V1 local prototype

SermonBridge lets a congregation follow one English sermon in English, French or Spanish. **Convex delivers live captions. Each listener’s browser can read them aloud.** V1 does not broadcast the preacher’s microphone audio.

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
