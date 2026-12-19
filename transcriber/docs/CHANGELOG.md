# Changelog

## Unreleased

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

## [0.0.1](https://github.com/etufarini/straggler_transcriber/releases/tag/0.0.1)

Historical macOS application distributed as a ZIP.
