<p align="center">
  <img src="transcriber/desktop/src-tauri/icons/icon.png" alt="Straggler Transcriber logo" width="96" height="96">
</p>

# Straggler Transcriber

Transcribe local MP3 and MP4 recordings on Linux and macOS with Cohere Transcribe 2.
Choose a file, a transcription quality preset and a language, then save the transcription
as text. Audio and transcripts stay on your computer; models are downloaded only
when you ask.

Straggler Transcriber is written for humans to read, maintain, and improve.

It belongs to the [Straggler family](https://github.com/etufarini/straggler)
of local AI desktop applications.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="transcriber/docs/screenshots/desktop-dark.png">
  <img src="transcriber/docs/screenshots/desktop-light.png" alt="First launch with an empty model cache" width="960">
</picture>

*Development version on macOS. Version 1.0.0 has an earlier layout.*

<a name="availability-and-requirements"></a>
## Download

### Download 1.0.0

| Platform | Installer |
| --- | --- |
| macOS 14+ · Apple silicon | [Download DMG](https://github.com/etufarini/straggler_transcriber/releases/download/straggler-transcriber-v1.0.0/Straggler-Transcriber-1.0.0-macos-arm64.dmg) |
| Ubuntu 24.04+ · x86-64 | [Download DEB](https://github.com/etufarini/straggler_transcriber/releases/download/straggler-transcriber-v1.0.0/straggler-transcriber_1.0.0_amd64.deb) |
| Ubuntu 24.04+ · ARM64 | [Download DEB](https://github.com/etufarini/straggler_transcriber/releases/download/straggler-transcriber-v1.0.0/straggler-transcriber_1.0.0_arm64.deb) |

[Release notes](https://github.com/etufarini/straggler_transcriber/releases/tag/straggler-transcriber-v1.0.0) · [SHA256 checksums](https://github.com/etufarini/straggler_transcriber/releases/download/straggler-transcriber-v1.0.0/SHA256SUMS)

The macOS build has an ad hoc signature and is not notarized. macOS may block it.
The installers include Python and the media decoder. Download a model separately
in the app on first use. You can also [run from source](#run-from-source).

The desktop targets Ubuntu 24.04+ (x86-64 or ARM64) and macOS 14+ (Apple silicon), with a
graphical session. You need enough RAM and disk space for the selected model.
A GPU is optional. Model downloads require an internet connection; transcription
uses only local model files. Windows packages are not currently supported.

<a name="first-launch"></a>
## Your first transcription

1. Choose or drop an MP3/MP4 recording.
2. Choose **Transcription quality** and **Language**. **Standard** and **Auto-detect** are the defaults.
   Both presets support [14 languages and Auto-detect](transcriber/docs/user/transcription.md#language).
3. If the selected model is missing, select **Download model**. Follow progress in the model
   panel until verification finishes, or select **Cancel** to stop. Manage files in **Settings → Models**.
4. Review the TXT destination. **Settings → Output** lets you choose a folder
   or turn off automatic saving. Check who can access a shared or synced folder.
5. Select **Start transcription**. **Stop** cancels the current operation.
6. Find the TXT beside the recording by default. Existing names get numbered
   copies. Use **Open TXT**, **Show in Finder** on macOS or **Show in Folder** on
   Linux. If automatic saving is off or fails, use **Save TXT**.

To keep future results in the app, enable **Settings → Storage → Keep transcript
history** before starting. Open [Transcripts](transcriber/docs/user/transcripts.md)
to find, rename or export a saved result. History is off by default.

<a name="models-and-hardware"></a>
Compare [model sizes and memory use](transcriber/docs/user/models.md).
The [user and developer guide](transcriber/docs/guide.md) covers appearance, storage and troubleshooting.

<a name="documentation"></a>
## Development

[Desktop commands](transcriber/desktop/README.md) · [Architecture](transcriber/docs/development/architecture.md) · [Changelog](transcriber/docs/CHANGELOG.md)

### Run from source

Install Node.js 22.13+, 24 or 26+, Rust 1.92+ with rustfmt/Clippy, Python 3.12 or
3.13 with venv support, and the platform's
[Tauri development prerequisites](https://v2.tauri.app/start/prerequisites/).
From the repository root, run:

```bash
npm --prefix transcriber/desktop ci
npm --prefix transcriber/desktop run desktop
```

`ci` installs JavaScript dependencies and automatically prepares the internal
Python environment with pinned, hash-verified dependencies. It downloads no models.
`desktop` opens the native application; Rust starts Python automatically whenever
needed. There is no additional service command. Use `desktop` again for later
sessions. If necessary, select an installed interpreter with `TRANSCRIBER_PYTHON`.

After development, close the app and reclaim disk space:

```bash
npm --prefix transcriber/desktop run clean
```

This removes only generated Rust files in `src-tauri/target`. Python dependencies,
models, application data, test evidence and packaging candidates are preserved.
The next native startup recompiles the removed files.

<a name="license"></a>
[Apache License 2.0](LICENSE)
