# Transcribe and save

Choose or drop an MP3/MP4 file. Uppercase extensions are accepted. The application
handles one file and one operation at a time. Choose **Language** and a
preset under **Transcription quality**.

Compare [models and download sizes](models.md). Once the model is available,
check the proposed TXT destination and select **Start transcription**.

## Language

Both presets support Arabic, Chinese (Mandarin), Dutch, English, French, German,
Greek, Italian, Japanese, Korean, Polish, Portuguese, Spanish and Vietnamese.
**Auto-detect** is the default on first launch. Existing language preferences
are preserved. Use **Settings → Transcription** to change the default.
Open **Language** and type the first letters of a name, then press Enter.
Home and End jump to the first and last choices. Escape cancels the selection.

Choose **Auto-detect** if you are unsure of the language. Cohere infers it
locally for each audio chunk. No additional model is required. The worker does
not report a detected language, so the archive and optional TXT filename
suffix show **Auto-detect**. For a known language, select it explicitly to
use the same prompt throughout the recording. This setting controls speech
recognition and does not translate the transcript.

## Processing

PyAV decodes the first audio stream to mono at 16 kHz. Cohere splits the decoded waveform near quiet points and processes one
chunk of up to 35 seconds at a time. The full waveform stays in memory.

If the decoder rejects an isolated audio packet, the app can fill its place
with silence in memory. The transcript preview reports the total loss in
milliseconds. Check the affected recording for missing words. The source file
stays intact and the warning is separate from the TXT and history entry.

Recovery requires decoded audio on both sides and a packet duration matching
the preceding audio frame, up to 100 ms. Transcription stops if the loss
exceeds 500 ms in total or 1% of the recording, whichever is smaller.

During transcription, **Stop** cancels the worker. Loading and decoding can
take time before the first percentage, which tracks processed audio duration.

An interrupted/failed transcription creates no new result. An earlier result stays
available until a replacement succeeds or is explicitly discarded.

When the result appears, **Recording options** lets you review the file or
run it again. The preview keeps the quality and language used for that result.
**New transcription** clears the current selection after any unsaved-result check.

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

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="../screenshots/settings-dark.png">
  <img src="../screenshots/settings-light.png" width="800" alt="Output settings with automatic saving and numbered copies enabled">
</picture>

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
result requires confirmation when neither a TXT nor an archive copy was saved.

[Back to the guide](../guide.md)
