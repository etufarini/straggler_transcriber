# Troubleshooting

- **npm ci cannot find Python:** install Python 3.12 or 3.13 with venv support,
  or prefix installation with `TRANSCRIBER_PYTHON=/absolute/path/to/python3.12`.
  Python 3.14 is not part of the supported source environment.
- **No matching binary wheel:** check Python version, operating system and CPU
  architecture. Installation uses binary wheels to avoid silently compiling
  inference dependencies. Intel macOS uses a separate compatible ONNX Runtime pin.
- **`metadata_errors` rejected when starting transcription:** update the source and
  rerun `npm --prefix transcriber/desktop ci`, then reopen the app. The locked PyAV
  18 dependency preserves the decoder API required by faster-whisper 1.2.1.
  Older packaged apps must be rebuilt to include the corrected dependencies.
- **Internal environment missing:** rerun `npm --prefix transcriber/desktop ci`.
  If an environment is damaged, remove only `transcriber/engine/.venv` and rerun
  installation. Do not remove user caches to fix development dependencies.
- **Model missing after an interrupted download:** use **Download model** again.
  The application verifies required files in the referenced local snapshot.
- **Expired Hugging Face token / 401 for a preset model:** the desktop uses anonymous
  downloads and needs no login. Restart after updating the source, or rebuild an
  older packaged application to include the corrected engine. Personal credentials
  remain available to CLI downloads of private models.
- **Whisper CUDA initialization failure:** CPU works without a GPU. CUDA execution needs
  the libraries required by the pinned CTranslate2 build; hardware and driver
  integration are separate from normal UI tests. If CUDA model initialization
  fails, the engine reports the reason and tries CPU initialization once.
- **Cannot save:** select **Retry** or use **Save TXT** to choose a writable destination. The in-memory result remains
  available for retry. Cancelling a save dialog does not mark it saved.
- **Browser preview cannot transcribe:** use `desktop` to open the native window.
  Browser fixtures are explicitly labelled simulations, never real transcription.

[Back to the guide](guide.md)
