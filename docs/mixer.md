# Church mixer setup and rehearsal

The browser needs a recording device. Ask the sound engineer for a dedicated preacher-only mix so music and crowd noise stay out of transcription. Keep the house speakers on their usual output.

```mermaid
flowchart LR
  Mic[Pastor’s mic] --> Mixer[Church mixer]
  Mixer --> PA[House PA]
  Mixer --> Feed[USB audio or interface]
  Feed --> Laptop[AmenLingo host]
  Laptop --> STT[AssemblyAI]
  STT --> Translation[Translated captions and speech]
  Translation --> Phones[Listener phones]
```

- **USB audio mixer** — Check that the USB port supports audio recording. Route the preacher feed to the USB recording channels and connect the mixer to the laptop.
- **Analogue mixer** — Connect a line-level AUX send to a USB audio interface’s line input. Select line mode and connect the interface to the laptop.
- **Never connect a powered speaker output to the laptop or interface.** Check the mixer manual and [input level guide](https://support.focusrite.com/hc/en-gb/articles/115004171025-What-are-the-differences-between-mic-line-and-instrument-level).

Select the mixer or interface in Chrome at `chrome://settings/content/microphone`, allow microphone access and reload the host page. Run **Test microphone locally**. Check normal and loud speech, mute the feed and verify silence.

## Rehearse with PipeWire on Linux

With PipeWire and FFmpeg installed, keep this running in one terminal.

```bash
pw-loopback -n sermon-test \
  -i "media.class=Audio/Sink node.name=sermon_feed node.description=TestFeed" \
  -o "media.class=Audio/Source node.name=sermon_mic node.description=TestMixer"
```

Select **TestMixer** in Chrome as above. In another terminal at the project root, run

```bash
wav=$(mktemp --suffix=.wav)
ffmpeg -y -i public/demo-audio/storm-en-16.mp3 "$wav" &&
  while pw-play --target sermon_feed "$wav"; do :; done
```

Stay silent while testing the meter. Stop playback with Ctrl+C and speak into the laptop. The meter should stay quiet. For a live rehearsal, use an approved sample, sign in, start a service and join on a phone via a reachable HTTPS address. Verify English, French and Spanish captions and sound. Live providers may charge for usage and the service publishes a public transcript. End the service, stop both commands with Ctrl+C, remove the temporary WAV and restore your usual microphone.

## Evidence and backlog

A previous local PipeWire simulation confirmed device creation, routing, mono 16 kHz capture and peak preservation. Browser capture, live transcription, phone playback and a physical mixer remain unverified.

- [ ] Add an input picker for built-in, USB, mixer, interface and virtual devices. Refresh on device changes and warn before switching a disconnected source.
- [ ] Show an input meter, silence and clipping warnings, and a healthy signal indicator next to the local test and start controls.
- [ ] Add a development-only **Simulate mixer** option that sends a recording through the real transcription and translation pipeline with explicit cost and publication warnings.
