# Development and architecture

Use installed Node.js 22.13+, 24 or 26+, Rust 1.92+ with rustfmt/Clippy, Python
3.12/3.13 and the host Tauri prerequisites. Node 24/Python 3.12 are used in CI.
Do not install system packages or download private toolchains during application
startup. Source installation uses npm's documented `postinstall` hook; it can
access package registries, but never downloads models.

```text
React features → typed desktop service → Tauri commands → Rust validation/storage
                                                       → owned Python worker
                                                       → PyAV and Cohere Transcribe 2
```

`src/services/desktop.ts` owns all native IPC, dialogs and lifecycle subscriptions.
Native commands are adapters; the Rust library validates/snapshots requests,
reserves a single operation, drains bounded pipes and owns cancellation/reaping.
One versioned JSON request produces progress plus one terminal response. Stderr
is diagnostic only. Python owns model cache interpretation and decoding/inference.
Preset definitions are shared from `engine/presets.json`. The app, archive
and worker use `engine/languages.json` for language choices. Only the explicit
`auto` value maps to a null language in the Cohere prompt. Invalid or missing
values are rejected before inference.

See the [desktop developer README](../../desktop/README.md) for commands and the [worker guide](fixtures.md) for protocol limits and fixtures. Use `bash transcriber/tests/run.sh` for complete
checks, with optional `frontend`, `runtime`, `browser`, `native` or `packaging`.
The normal suite does not load models or use GPU/network inference. Real audio
quality and native OS dialogs still need separate integration/manual validation.

To compare Standard with High Accuracy, use pre-downloaded models,
short mono 16 kHz PCM16 WAV files and independent UTF-8 references with matching
names. Run from the repository root. Use a language code from
`engine/languages.json` or `auto`. The optional word error calculation assumes
word boundaries recognizable by the regular expression. Avoid using it for
unsegmented Chinese and Japanese text.

```bash
for model in Standard "High Accuracy"; do
  transcriber/engine/.venv/bin/python transcriber/tests/benchmark_asr.py "$model" /path/to/cache clips/*.wav --lang it --references refs
done
```

Compare the same recordings and language. Lower word error rates are better.
Each clip's `elapsed_seconds` includes model loading, decoding and transcription.

The diagnostic writes JSON lines to stdout and aggregate word error rate to
stderr. It ignores case and punctuation, splits words at apostrophes and keeps
accents and digits. Omit `--references` to inspect outputs without scoring.

After final native validation, close the application and run:

```bash
npm --prefix transcriber/desktop run clean
```

It deletes only `src-tauri/target`, ignoring external target-directory overrides.
Python/npm dependencies, models, test evidence and packaging candidates remain.
Builds use limited debug information without incremental compilation to bound
development disk usage. The next native build recompiles removed artifacts.

## Export ownership

The renderer snapshots the options and requested destination when a run starts.
The native service returns the committed path or an explicit collision.
Rust syncs the temporary file in the destination directory and uses a
no-clobber commit for numbered copies. Only a confirmed replacement may
overwrite a file. Pending saves remain part of the window shutdown decision.

## Local archive

Rust checks the persisted opt-in before creating a record. Each entry has a
native ID independent of its title. Creation uses a no-clobber commit. Edits
replace only the four personal metadata fields and update time, using an atomic
write. Search scans records locally and returns excerpts. Opening or exporting
an item loads its full text by ID. Unreadable entries are counted and preserved.
The worker reports duration in seconds from decoded sample count. It never
reads or writes the archive.

[Back to the guide](../guide.md)
