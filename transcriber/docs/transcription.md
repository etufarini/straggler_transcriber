# Transcribe and save

Choose or drop an MP3/MP4 file. Uppercase extensions are accepted. The application
handles one file and one operation at a time. Select Italian or English and a
preset under **Transcription quality**.

| Preset | Model | Decoding mode |
| --- | --- | --- |
| Standard (default) | `cohere-transcribe-2.0-nano` | verbatim |
| High Accuracy | `cohere-transcribe-2.0` | verbatim |

Both Cohere models use the CPU and retain spoken repetitions and fillers.
Standard needs about 870 MiB of weights. High Accuracy needs about 4 GiB
and peaked at about 13 GiB of RAM in a two-minute Linux CPU test.
Each model downloads separately. Existing models remain intact.

PyAV decodes the first audio stream to mono at 16 kHz. Cohere splits the decoded waveform near quiet points and processes one
chunk of up to 35 seconds at a time. The full waveform stays in memory.

**Download model** is an explicit network action. Until the required local files
resolve, the model remains missing/incomplete and **Start transcription** stays
disabled. **Check model** refreshes availability if files were changed outside the
application.

Follow the selected model on the main screen or in **Settings → Models**.
During preparation the bar has no percentage. When the total is known, it
shows how much of the pending files is on disk, including resumed data.
Complete cached files are excluded. The average network speed can differ
from the rate of file completion because the transfer may be compressed.
The time estimate appears after enough data is available. If updates stall,
the estimates disappear. Select **Cancel** to stop a download.

At 100% the app still needs to check the files. Wait for **Available locally**.
During transcription, **Stop** cancels the worker. Loading and decoding can
take time before the first percentage, which tracks processed audio duration.

An interrupted download may leave Hub-managed partial files; a later explicit
download lets the Hub client recover them. Partial folders are not treated as ready.
An interrupted/failed transcription creates no new result. An earlier result stays
available until a replacement succeeds or is explicitly discarded.

## Find the TXT

Before starting, check the suggested path under **Save automatically**.
Select **Change…** to review output settings. A shared drive or a synced folder
may make the text available to others.

When transcription finishes, the default is to save `Interview.mp3` as
`Interview.txt` in the same folder. If the name is taken, the app tries
`Interview (2).txt`, then `Interview (3).txt`. The result shows the final path.

- **Open TXT** opens the saved copy in the system editor.
- **Show in Finder** or **Show in Folder** reveals it. Linux opens the containing
  directory if the file manager cannot select an individual item.
- **Copy** puts the entire preview on the system clipboard. Clipboard managers
  and device sync may retain that text.
- **Save as…** writes another copy and displays its location.
- **New transcription** clears the preview and restores the default options.

## Configure output

[<img src="screenshots/desktop-settings.png" width="800" alt="Output settings with automatic saving and numbered copies enabled">](screenshots/desktop-settings.png)

Open **Settings → Output**. Choose the recording folder, the dedicated
`Straggler Transcriber` folder under Documents or a custom folder. Use the
original name or append ` - Transcript`, the language or the local start time
(e.g. `Interview - 2026-03-16 14-30.txt`). Select **Keep both files** or
**Ask before replacing**. Cancelling a replacement keeps the existing file.

Use **Settings → Transcription** to set the default quality and language.
**Apply changes** saves your preferences. **Back** discards the draft.
The main screen lets you override quality and language for a recording.

## Save manually or recover a failed save

Turn off automatic saving to choose a destination each time with **Save TXT**.
Use Command+S on macOS or Ctrl+S on Linux to save. Add Shift to choose a
destination explicitly. A saved result opens Save As with either shortcut.

A write failure keeps the preview available. Restore access and select **Retry**
or use **Save TXT** for another folder. Exports are atomic UTF-8 files.
Cancelling a dialog leaves the result intact. Closing or replacing an unsaved
result requires confirmation. There is no transcript history or crash recovery.

[Back to the guide](guide.md)
