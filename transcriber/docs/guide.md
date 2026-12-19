# Straggler Transcriber user and developer guide

Straggler Transcriber converts one local MP3 or MP4 recording into TXT using
Cohere Transcribe 2 and faster-whisper. The application owns its internal Python process; no separate
service or local HTTP port is required.

## Getting started

The desktop targets Ubuntu 24.04+ and macOS 14+, x86_64/ARM64, with a graphical
session. Windows is not currently a native target. A GPU is optional. Memory,
disk usage and transcription time depend on the selected model and recording;
the application does not invent fixed hardware requirements.

Run from source using the [root README](../../README.md#run-from-source). `npm ci` installs code dependencies and
prepares the internal Python environment. `npm run desktop` opens the application
and starts the worker automatically when needed. A missing model never blocks
opening the app. Published older Qt packages are separate from this Tauri rewrite;
no Tauri release is currently advertised.

## Transcribe and save

[Choose a recording and model](transcription.md) · [Find the TXT](transcription.md#find-the-txt) · [Output settings](transcription.md#configure-output)

## Models, data and privacy

[Downloads, cache, storage and privacy](models-and-data.md)

## Command-line interface

[Run the Python CLI](cli.md)

## Troubleshooting

[Resolve installation, decoding, download and export problems](troubleshooting.md)

## Development and architecture

[Architecture and testing](architecture.md) · [Desktop commands and test contracts](../desktop/README.md)

## Packaging and releases

[Build and verify a release candidate](packaging-and-releases.md) · [Changelog](CHANGELOG.md)
