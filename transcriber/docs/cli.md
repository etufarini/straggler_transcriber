# Command-line interface

The original CLI remains available, sharing the engine. From the repository root:

```bash
transcriber/engine/.venv/bin/python transcriber/engine/transcription_cli.py --input recording.mp3 --model small --mode balanced --lang it --local-files-only
```

For Cohere, use `--model cohere-transcribe-2.0-nano` or `--model cohere-transcribe-2.0`
with `--lang it` or `--lang en`. Both use
verbatim decoding regardless of the Whisper `--mode` option and reject
`--prompt`. On Intel Macs use the Whisper options.

For the desktop cache, add `--model-cache-dir /absolute/path/to/the/cache`.
Omitting `--input` still requires exactly one supported file in the current
directory. `--output`, `--prompt`, `--model`, `--mode`, `--lang`, `--stdout` and
`--local-files-only` retain their meanings. Without `--local-files-only`, the CLI
retains its original ability to download its requested model. The GUI always
requires a separate download action. Exit codes remain 0 for success, 1 for an
input/transcription/storage failure, and 2 for empty output.

Desktop output preferences do not apply to the CLI. By default it writes beside
the recording and can replace an existing TXT. Use `--output` to choose a new path.

[Back to the guide](guide.md)
