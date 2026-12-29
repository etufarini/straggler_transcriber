# File formats

| File | Behavior |
| --- | --- |
| MP3, MP4 | Select one local file. Extensions are case-insensitive. PyAV decodes the first audio stream. An MP4 with video alone has no audio to transcribe. |
| TXT | UTF-8 transcript text. Exporting excludes private labels and audio recovery warnings. |
| JSON | Internal preferences and [history records](storage.md) live separately. Edit supported fields in Transcripts. |

For a damaged recording, see [audio recovery](../user/transcription.md#processing).

[Back to the guide](../guide.md)
