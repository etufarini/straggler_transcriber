# Transcribe and save

Choose or drop an MP3/MP4 file. Uppercase extensions are accepted. The application
handles one file and one operation at a time. Choose **Language** and a
preset under **Transcription quality**.

| Preset | Model | Decoding mode |
| --- | --- | --- |
| Standard (default) | `cohere-transcribe-2.0-nano` | verbatim |
| High Accuracy | `cohere-transcribe-2.0` | verbatim |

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

Both Cohere models use the CPU and retain spoken repetitions and fillers.
Standard needs about 870 MiB of weights. High Accuracy needs about 4 GiB
and peaked at about 13 GiB of RAM in a two-minute Linux CPU test.
Each model downloads separately. Existing models remain intact.

PyAV decodes the first audio stream to mono at 16 kHz. Cohere splits the decoded waveform near quiet points and processes one
chunk of up to 35 seconds at a time. The full waveform stays in memory.

If the decoder rejects an isolated audio packet, the app can fill its place
with silence in memory. The transcript preview reports the total loss in
milliseconds. Check the affected recording for missing words. The source file
stays intact and the warning is separate from the TXT and history entry.

Recovery requires decoded audio on both sides and a packet duration matching
the preceding audio frame, up to 100 ms. Transcription stops if the loss
exceeds 500 ms in total or 1% of the recording, whichever is smaller.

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
result requires confirmation when neither a TXT nor an archive copy was saved.

## Saved transcripts

History is off by default. To keep future results, open **Settings → Storage**,
enable **Keep transcript history** and select **Apply changes**. This works
independently of automatic TXT saving. Existing TXT files are not imported.
Only completed transcriptions are archived. Check for **Saved in Transcripts**
before discarding a preview. If archiving fails, save a TXT while the preview
is still open.

With history enabled, the sidebar shows the six most recent titles. Choose
a title to read it, **Search** to focus the archive search box or **Favorites**
to see starred entries. Use **Toggle sidebar** in the top bar to hide or show
these shortcuts. **New transcript** clears the current recording and preview
after asking about any unsaved result.

To browse all entries, select **Transcripts** in the top bar. In compact windows, use the gear icon
for Settings. **Back** returns to the current recording and preview.

- Search titles, descriptions, tags and the full text. Select **Favorites** to
  limit results to starred items. Sort by date or title.
- Select a card to read the full text, copy it or expand **Recording details**.
  The original media can be moved or removed. Duration reflects decoded audio
  rounded to seconds, when available.
- Select the title in the detail view or **More actions → Rename and edit**
  on a card. Change the title, description, comma-separated tags or favorite
  status. Select **Save changes** or press Escape to cancel. A description
  replaces the excerpt on the card. The text and technical details are read-only.
- Select **Export TXT** to choose a destination. The current title supplies the
  suggested filename. Only transcript text is exported.
- **Delete** requires confirmation and removes only the archive entry. Existing
  exports and recordings are untouched. If this removes the only stored copy of
  the current result, its preview becomes unsaved again.

To remove several entries, check their boxes or choose **Select all**.
With search or Favorites active, **Select all results** includes only matching
entries. Changing the search or Favorites filter clears the selection. Sorting
keeps it. Review the count and choose **Delete selected**. Cancel to keep
everything or confirm once. If some deletions fail, review the error and retry
the remaining selected entries. Recordings and exported TXT files are kept.

Turning history off stops new entries and keeps existing ones available.
See [local data and privacy](models-and-data.md#transcript-archive).

[Back to the guide](guide.md)
