# AmenLingo

**[View Video Demo](https://www.youtube.com/watch?v=YOUR_VIDEO_ID)** · **[Live App](https://sermon-bridge-seven.vercel.app/)**

My pastor once went to preach in a community where the people he’d come to meet didn’t understand English. We couldn’t find an interpreter. That day, he couldn’t preach to them and only the English-speaking congregants understood him.

I kept coming back to one question. **What good is a microphone if everyone can hear you and no one understands you?**

I built AmenLingo so someone in that congregation could take out their phone, choose a supported language and follow along from the first verse.

## One sermon, three languages

The pastor speaks in English. You scan a QR code, put on your headphones and choose English, French or Spanish. You can listen, read live captions or do both. No listener account is needed.

When the pastor says “Mark chapter two, verse five,” you can open the passage right there. After church, search for the part you remember, read it in context and see how it connects to last Sunday’s message.

**Try it.** Play the short preview on the home page and switch languages to hear the same line in another voice. Then search Recent for _faith_ and open **Connections** to compare two Sundays side by side.

**Before hosting**, get permission. Live services automatically publish a public guide with the transcript and available translations. AI can make mistakes. Check important wording against the original.

## Architecture

The church shares one audio stream per language. Adding another listener doesn’t require translating the sermon again.

```mermaid
flowchart TD
  Mic[Host microphone] --> Track[Cloned audio track]
  Track --> LK[LiveKit WebRTC]
  LK --> EN[English listener]
  Mic --> PCM[AudioWorklet, 100 ms PCM frames]
  PCM -->|While LiveKit is unavailable| WAV[Convex WAV clips]
  WAV --> EN
  PCM --> Buffer[Up to 10 seconds of unsent frames]
  Buffer --> STT[AssemblyAI streaming transcription]
  STT -->|Final turns| Host[Host queue]
  Host --> Room[Convex room and Cloudflare translation]
  Room --> Captions[Reader captions and Scripture]
  Room --> Voice[AssemblyAI speech synthesis]
  Voice --> Files[Shared French and Spanish audio in Convex]
  Files --> Player[Listener Web Audio queue]
```

## Run it yourself

Run locally

Install Node.js 22.12 or newer and Bun. From the repository root, run

```sh
bun install --frozen-lockfile
bun run dev
```

Open the Next.js address printed in the terminal. Try the sample sermon without API keys, or configure the providers below for live speech.

Configure providers

Open the Convex dashboard printed by the local launcher. Under **Deployment Settings → Environment Variables**, add the following settings.

- `ASSEMBLYAI_API_KEY` for transcription and spoken translations.
- `CLOUDFLARE_ACCOUNT_ID` and `CLOUDFLARE_API_TOKEN` for translation and study guides.
- Optional `SUPERMEMORY_API_KEY` and a dedicated `SERMON_NAMESPACE` for archive search.

Rehearse on two phones

1. Open a configured HTTPS deployment on both phones. Use test content because finished guides are public.
2. On the first phone, choose **Host a service**, start the service and allow microphone access.
3. On the second, scan the QR code, put on headphones and select French or Spanish.
4. Say “Mark chapter two, verse five” in English. Check the captions, audio and Scripture link, then end the service and open **Recent**.

## Credits

The five sample studies adapt Charles Spurgeon’s [Mr. Fearing Comforted](https://www.spurgeon.org/sermons/mr-fearing-comforted), [Faith and Regeneration](https://www.spurgeon.org/sermons/faith-and-regeneration), [Abraham’s Prompt Obedience to the Call of God](https://www.spurgeon.org/sermons/abrahams-prompt-obedience-to-the-call-of-god), [A Plain Answer to an Important Enquiry](https://www.spurgeon.org/sermons/a-plain-answer-to-an-important-enquiry) and [How Faith Comes](https://www.spurgeon.org/sermons/how-faith-comes) in my own way, after learning and understanding them.
