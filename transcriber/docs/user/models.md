# Choose and download a model

Select a quality preset on the main screen. Open **Settings → Models** to
inspect both presets, check local files or open the [cache folder](../reference/storage.md).

| Preset | Model | Decoding mode |
| --- | --- | --- |
| Standard (default) | `cohere-transcribe-2.0-nano` | verbatim |
| High Accuracy | `cohere-transcribe-2.0` | verbatim |

Both Cohere models use the CPU and retain spoken repetitions and fillers.
Standard needs about 870 MiB of weights. High Accuracy needs about 4 GiB
and peaked at about 13 GiB of RAM in a two-minute Linux CPU test.
Each model downloads separately. Existing models remain intact.

**Download model** is an explicit network action. Until the required local files
resolve, the model remains missing/incomplete and **Start transcription** stays
disabled. **Settings → Models → Check model** refreshes availability if files were changed outside the
application.

Follow the selected model on the main screen or in **Settings → Models**.
During preparation the bar has no percentage. When the total is known, it
shows how much of the pending files is on disk, including resumed data.
Complete cached files are excluded. The average network speed can differ
from the rate of file completion because the transfer may be compressed.
The time estimate appears after enough data is available. If updates stall,
the estimates disappear. Select **Cancel** to stop a download.

At 100% the app still needs to check the files. Wait for **Ready for offline transcription** on the main screen or **Available locally** in Models.
An interrupted download may leave Hub-managed partial files; a later explicit
download lets the Hub client recover them. Partial folders are not treated as ready.

[Back to the guide](../guide.md)
