# Worker and fixture contracts

`engine/presets.json` and `engine/languages.json` define the preset and language
choices used by Python, native validation and the frontend. The frozen engine
includes both files. The worker reads one JSON line from stdin, limited to 64 KiB. It emits
version 1 JSON lines with operation `id` and `event` (`progress`, `result`, `error`).
Messages are limited to 32 MiB. Stdout carries protocol messages and Rust retains
bounded stderr diagnostics. Inspection has a 30-second deadline. Inference and
downloads remain cancellable with no fixed time limit. After a validated result,
Rust allows 30 seconds for a transcription worker to exit and five seconds for
other operations. It retains and reaps the owned child on every exit path.

Automatic saving and history require one valid transcript and a clean exit.
If Rust has to kill the transcription worker after the deadline, it checks the
exit signal and drains stdout before offering the text for manual review.
Only Rust can set `workerExitTimedOut`. Cancellation, unexpected exits and extra
protocol messages still fail the operation.

Download events use `preparing`, `downloading` and `verifying`. The middle phase
reports `completedBytes` and nullable `totalBytes`, `percent`, `bytesPerSecond`
and `secondsLeft`. The pinned Hub exposes separate aggregate counters for
network and reconstructed bytes. Test both on upgrades. Only a successful
terminal result and local inspection can mark the model available.

Tests use temporary user directories and fake workers. Browser fixtures load only
when Vite serves an explicit scenario; release assets exclude them. Preview URLs:

```text
http://127.0.0.1:1420/?scenario=ready
http://127.0.0.1:1420/?scenario=missing
http://127.0.0.1:1420/?scenario=transfer
http://127.0.0.1:1420/?scenario=unknown-size
http://127.0.0.1:1420/?scenario=incomplete
http://127.0.0.1:1420/?scenario=slow
http://127.0.0.1:1420/?scenario=failure
http://127.0.0.1:1420/?scenario=exit-timeout
http://127.0.0.1:1420/?scenario=save-error
http://127.0.0.1:1420/?scenario=archive-error
```

All are labelled simulations. They do not prove inference quality or native
dialog behavior. Python tests exercise actual local Hub snapshot resolution,
normalization and decoding of generated MP3/MP4 files without model weights or
network access. The upstream contracts are
[PyAV](https://github.com/PyAV-Org/PyAV),
[Tauri IPC channels](https://v2.tauri.app/develop/calling-frontend/#channels) and
[PyInstaller onedir bundles](https://pyinstaller.org/en/stable/operating-mode.html).

[Back to the guide](../guide.md)
