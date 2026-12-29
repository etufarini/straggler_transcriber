# Storage locations

Models live in the native application data directory under `models/faster-whisper`:

- Linux: `${XDG_DATA_HOME:-$HOME/.local/share}/io.github.etufarini.faster-whisper-transcriber/models/faster-whisper`.
- macOS: `~/Library/Application Support/io.github.etufarini.faster-whisper-transcriber/models/faster-whisper`.

When the previous macOS cache exists at `~/Library/Application Support/faster_whisper_transcriber/models/faster-whisper`,
the application reuses it in place. It does not copy, delete or merge models.
**Open model folder** opens the actual selected cache. Historical directory names are
preserved so existing Cohere files remain discoverable.

Only explicit model downloads contact the model host. Inspection/transcription
use local-files-only and worker offline mode. Telemetry is disabled in the worker.
Desktop model downloads are anonymous: they do not read or refresh personal
Hugging Face credentials, so an expired login cannot block a public preset model.
Audio paths and transcripts are not sent to a cloud transcription service. The
renderer loads local assets without external fonts or scripts. Worker diagnostics
are bounded and appear on failure; source development may print errors in its
terminal. Transcripts are never automatically written to browser storage.

Back up saved TXT files and the model cache as needed. Uninstalling an application
does not imply deleting those separate files. `npm run clean` never deletes them.

The desktop saves defaults and the chosen output location in `preferences.json`
under the platform configuration directory for
`io.github.etufarini.faster-whisper-transcriber` (Application Support on macOS,
`$XDG_CONFIG_HOME` or `~/.config` on Linux). This file contains no transcript
history. [Review the model mapping and memory estimates](../user/models.md).

The appearance choice is stored separately in local WebView storage. The website has its own preference.

## Transcript archive

Optional history stores one plain JSON file per result under `transcripts/`
in the application data directory listed above, separate from the model cache.
The archive contains transcript text, recording filename, duration when available,
language, quality, model, timestamps and personal labels. It contains no recording
media or source directory. The archive is local and is not encrypted by the app.
Consider who can access device backups and your user account before enabling it.
Back up the directory if needed. Deleting an entry cannot remove external copies.

[Back to the guide](../guide.md)
