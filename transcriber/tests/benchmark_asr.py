"""
benchmark_asr.py

Optional offline transcription comparison, separate from CI. Run one model per process
with a local snapshot and identical 16 kHz mono PCM WAV clips. Only provide a
reference directory for independently transcribed clips with matching TXT stems.

Example: python benchmark_asr.py Standard /path/to/cache clips/*.wav --references refs
Run with the engine environment and the same cache as the desktop. No model is downloaded.
"""

import argparse
import json
import os
from pathlib import Path
import re
import sys
import time
import wave

ENGINE = Path(__file__).resolve().parents[1] / "engine"
sys.path.insert(0, str(ENGINE))


# Compare words without case or punctuation, preserving digits and accents.
def word_errors(reference, prediction):
    expected = re.findall(r"\w+", reference.casefold())
    actual = re.findall(r"\w+", prediction.casefold())
    if not expected:
        raise ValueError("Reference must contain words.")
    previous = list(range(len(actual) + 1))
    for index, word in enumerate(expected, 1):
        row = [index]
        for j, candidate in enumerate(actual, 1):
            row.append(min(row[-1] + 1, previous[j] + 1, previous[j - 1] + (word != candidate)))
        previous = row
    return previous[-1], len(expected)


# Stream one JSON record per clip so interrupted experiments retain evidence.
def main():
    os.environ["HF_HUB_OFFLINE"] = "1"
    from worker import PRESETS
    from transcription_core import decode_audio_for_transcription
    from cohere_engine import LANGUAGES, snapshot_path, transcribe

    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("name", choices=PRESETS)
    parser.add_argument("cache", type=Path)
    parser.add_argument("clips", nargs="+", type=Path)
    parser.add_argument("--references", type=Path)
    parser.add_argument("--lang", choices=LANGUAGES, default="it")
    args = parser.parse_args()
    preset = PRESETS[args.name]
    snapshot = snapshot_path(preset["model"], args.cache)
    if snapshot is None:
        parser.error("Download the selected model first.")
    errors = words = 0
    for path in args.clips:
        with wave.open(str(path), "rb") as source:
            if source.getparams()[:3] != (1, 2, 16000):
                parser.error(f"Expected mono 16-bit PCM at 16 kHz: {path}")
            seconds = source.getnframes() / 16000
        start = time.perf_counter()
        audio, replaced_ms = decode_audio_for_transcription(path)
        if replaced_ms:
            parser.error("Benchmark clips must decode without audio loss.")
        text = transcribe(audio, snapshot, args.lang, None, None)
        record = dict(model=preset["model"], language=args.lang, clip=path.name,
                      seconds=seconds, elapsed_seconds=time.perf_counter() - start, text=text)
        if args.references:
            reference = (args.references / path.with_suffix(".txt").name).read_text(encoding="utf-8")
            record["errors"], record["words"] = word_errors(reference, text)
            errors += record["errors"]
            words += record["words"]
        print(json.dumps(record, ensure_ascii=False), flush=True)
    if words:
        print(f"{args.name} WER: {errors}/{words} = {errors / words:.2%}", file=sys.stderr)


if __name__ == "__main__":
    main()
