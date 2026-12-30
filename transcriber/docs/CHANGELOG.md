# Changelog

## 1.1.0

- Desktop and Pages follow System, Light or Dark. Transcripts groups search,
  favorites and recent results. The recording view shows download guidance
  only when a model is missing. History remains off by default.
- Transcription can continue past isolated damaged audio packets. The result
  shows how much audio was replaced with silence. The recording stays intact.
- If the worker takes too long to exit after returning a valid transcript,
  the preview stays available for review and manual TXT export.

## 1.0.0

### macOS installer correction

The replacement DMG seals the app resources and signs the embedded Python
runtime and native libraries ad hoc. The tag and both Ubuntu packages are
unchanged. If you have the original image, download the DMG again and
[verify the new copy](development/releases.md#verify-the-macos-download).
The app still lacks Developer ID signing and Apple notarization.

| DMG | SHA-256 |
| --- | --- |
| Corrected | `3e15f60da58d48d46bec33a28c8a0cbd2a628cf29811774363bd4af43da42bf5` |
| Superseded | `35695daa74a2d37b6cce657ca36ef50a890329b2f225bd077988acb0a2de1bb3` |

### Features

- Optional local transcript history supports search, sorting, editable titles,
  descriptions, tags, favorites and later TXT export. Enable it in Settings → Storage.
- Select multiple transcripts or all matching results and delete them with one confirmation.
- Desktop transcription now uses only Cohere Transcribe 2 on Linux and
  Apple silicon. The Python CLI and Intel Mac targets have been removed.
- The model panel displays download progress, network speed and estimated
  time remaining when available. Model files are checked before use.
- The Tauri desktop app runs an integrated Python worker on Linux and macOS.
- Both presets support 14 languages. New installations default to per-chunk
  Auto-detect. Type a prefix to navigate the scrollable language menu.
- Progress bars have extra spacing and scroll into view when work starts.
  Downloads remain explicit and cancellable.
- Transcripts save beside the recording by default. Existing names get numbered
  copies. Choose a different location or manual saving in Settings.
- Preview and copy the text, open the TXT or reveal it in the file manager.
- Native package candidates include the worker and dependency information.
