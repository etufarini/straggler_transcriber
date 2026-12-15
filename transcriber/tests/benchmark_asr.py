"""
benchmark_asr.py

Optional offline Italian comparison, separate from CI. Run one model per process
with a local snapshot and identical 16 kHz mono PCM WAV clips. Only provide a
reference directory for independently transcribed clips with matching TXT stems.

Example: python benchmark_asr.py High /path/to/cache clips/*.wav --references refs
Run with the engine environment and the same cache as the desktop. Use large-v3
to compare against the original High preset. No model is downloaded.
"""

import argparse
import json
import os
from pathlib import Path
import re
import sys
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
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("name", choices=["Medium", "High", "Low", "large-v3"])
    parser.add_argument("cache", type=Path)
    parser.add_argument("clips", nargs="+", type=Path)
    parser.add_argument("--references", type=Path)
    args = parser.parse_args()
    os.environ["HF_HUB_OFFLINE"] = "1"
    from worker import PRESETS
    from transcription_core import transcribe, model_exists_in_cache

    preset = PRESETS.get(args.name, {"model": "large-v3", "mode": "accurate"})
    if not model_exists_in_cache(preset["model"], args.cache):
        parser.error("Download the selected model first.")
    errors = words = 0
    for path in args.clips:
        with wave.open(str(path), "rb") as source:
            if source.getparams()[:3] != (1, 2, 16000):
                parser.error(f"Expected mono 16-bit PCM at 16 kHz: {path}")
            seconds = source.getnframes() / 16000
        text = transcribe(path, "it", None, preset["model"], preset["mode"], args.cache, True)
        record = dict(model=preset["model"], clip=path.name, seconds=seconds, text=text)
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
