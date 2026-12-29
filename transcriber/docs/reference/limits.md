# Limits

The app handles one recording and one operation at a time. Stop an active
operation before starting another. Decoded audio stays in memory, so long
recordings require additional RAM beyond the [model weights](../user/models.md).

Cohere processes chunks of up to 35 seconds. See [processing](../user/transcription.md#processing)
for damaged packet thresholds and [worker contracts](../development/fixtures.md)
for message sizes and shutdown deadlines. **Recent** shows six matches. Use **All**
to browse the complete archive.

[Back to the guide](../guide.md)
