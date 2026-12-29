# Troubleshooting

- **npm ci cannot find Python:** install Python 3.12 or 3.13 with venv support,
  or prefix installation with `TRANSCRIBER_PYTHON=/absolute/path/to/python3.12`.
  Python 3.14 is not part of the supported source environment.
- **No matching binary wheel:** check Python version, operating system and CPU
  architecture. Installation uses binary wheels to avoid silently compiling
  inference dependencies. On macOS use native ARM64 tools on Apple silicon.
- **No audio stream or decoding failed** — check that your recording contains
  a playable audio track. MP4 files containing only video cannot be transcribed.
- **Cannot safely recover damaged audio** — the damage is too extensive or
  its duration cannot be verified. Try exporting a fresh MP3 or MP4 from the
  source. Some players skip damaged sections during playback. See
  [audio recovery limits](transcription.md#processing).
- **Download progress is unavailable** — preparation or incomplete size metadata
  can leave the indicator indeterminate. If the connection fails, start the
  download again. The model stays unavailable until verification succeeds.
- **Internal environment missing:** rerun `npm --prefix transcriber/desktop ci`.
  If an environment is damaged, remove only `transcriber/engine/.venv` and rerun
  installation. Do not remove user caches to fix development dependencies.
- **Model missing after an interrupted download:** use **Download model** again.
  The application verifies required files in the referenced local snapshot.
- **Expired Hugging Face token / 401 for a preset model:** the desktop uses anonymous
  downloads and needs no login. Restart after updating the source, or rebuild an
  older packaged application to include the corrected engine.
- **Cannot save:** select **Retry** or use **Save TXT** to choose a writable destination. The in-memory result remains
  available for retry. Cancelling a save dialog does not mark it saved.
- **The engine took too long to close** — the engine returned a transcript but
  did not close within 30 seconds. Review the preview and choose **Save TXT**
  before closing. Automatic export and transcript history are skipped for this
  result. Older versions that only display an error require a new transcription.
- **Browser preview cannot transcribe:** use `desktop` to open the native window.
  Browser fixtures are explicitly labelled simulations, never real transcription.

[Back to the guide](../guide.md)
