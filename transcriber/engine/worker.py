#!/usr/bin/env python3
"""
worker.py

Execute one native request. Stdout contains only versioned JSON-lines messages;
all third-party output goes to stderr. No model is downloaded during inspection
or transcription, including when an inherited Hub environment enables networking.
"""
from __future__ import annotations

import contextlib
import json
import os
from pathlib import Path
import sys

import cohere_engine
from transcription_core import AUDIO_SAMPLE_RATE, decode_audio_for_transcription

PRESETS = json.loads(Path(__file__).with_name("presets.json").read_text(encoding="utf-8"))


# Flush one complete protocol message before any potentially blocking inference.
def emit(output, request_id: int, event: str, **values) -> None:
    output.write(json.dumps({"version": 1, "id": request_id, "event": event, **values}, ensure_ascii=False) + "\n")
    output.flush()


# Validate literal request data before file access or importing inference libraries.
def validate_request(request: object) -> dict:
    if not isinstance(request, dict) or type(request.get("version")) is not int or request["version"] != 1:
        raise ValueError("Unsupported worker protocol version.")
    if type(request.get("id")) is not int or request["id"] < 1:
        raise ValueError("Invalid operation identifier.")
    if request.get("action") not in ("inspect", "download", "transcribe"):
        raise ValueError("Unknown worker action.")
    cache = request.get("cacheDir")
    if not isinstance(cache, str) or not Path(cache).is_absolute():
        raise ValueError("The model cache must be an absolute path.")
    if request["action"] != "inspect" and request.get("preset") not in PRESETS:
        raise ValueError("Unknown transcription preset.")
    if request["action"] == "transcribe":
        media = request.get("input")
        if not isinstance(media, str) or not Path(media).is_absolute():
            raise ValueError("The input must be an absolute media path.")
        if Path(media).suffix.lower() not in (".mp3", ".mp4") or not Path(media).is_file():
            raise ValueError("Choose an existing MP3 or MP4 file.")
        cohere_engine.validate_language(request.get("language"))
    return request


# Run the requested action with offline inspection/transcription and explicit download.
def execute(request: dict, output) -> dict:
    request_id = request["id"]
    cache = Path(request["cacheDir"])
    action = request["action"]
    os.environ["HF_HUB_OFFLINE"] = "0" if action == "download" else "1"
    os.environ["HF_HUB_DISABLE_TELEMETRY"] = "1"
    if action == "inspect":
        return {"models": {name: cohere_engine.snapshot_path(preset["model"], cache) is not None
                           for name, preset in PRESETS.items()}}
    model = PRESETS[request["preset"]]["model"]

    # Every update belongs to this single worker invocation.
    def report(phase, percent, **metrics):
        emit(output, request_id, "progress", phase=phase, percent=percent, **metrics)

    if action == "download":
        report("preparing", None)
        cohere_engine.snapshot_path(model, cache, report=report)
        return {"available": True}
    snapshot = cohere_engine.snapshot_path(model, cache)
    if snapshot is None:
        raise FileNotFoundError("The selected model is missing or incomplete. Download it first.")
    report("loading", None)
    audio, replaced_ms = decode_audio_for_transcription(Path(request["input"]))
    text = cohere_engine.transcribe(audio, snapshot, request["language"], None,
                                    lambda value: report("transcribing", value))
    if not text:
        raise RuntimeError("No speech was transcribed from this file.")
    result = {"text": text, "duration": round(len(audio) / AUDIO_SAMPLE_RATE)}
    if replaced_ms:
        result["replacedAudioMs"] = replaced_ms
    return result


# Keep import noise away from stdout and convert failures to a single terminal event.
def main() -> int:
    output = sys.stdout
    request_id = 0
    try:
        line = sys.stdin.buffer.readline(65537)
        if len(line) > 65536:
            raise ValueError("Worker request exceeds the size limit.")
        decoded = json.loads(line)
        if isinstance(decoded, dict) and type(decoded.get("id")) is int and decoded["id"] > 0:
            request_id = decoded["id"]
        request = validate_request(decoded)
        with contextlib.redirect_stdout(sys.stderr):
            result = execute(request, output)
        emit(output, request_id, "result", **result)
        return 0
    except Exception as error:
        print(f"{type(error).__name__}: {error}", file=sys.stderr)
        emit(output, request_id, "error", message=str(error))
        return 1


if __name__ == "__main__":
    if sys.argv[1:] == ["--check-runtime"]:
        import av
        cohere_engine.runtime()
    else:
        raise SystemExit(main())
