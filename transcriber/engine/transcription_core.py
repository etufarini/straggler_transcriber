"""
transcription_core.py
Decode the first audio stream to the mono waveform required by Cohere.
"""
from fractions import Fraction
from pathlib import Path

AUDIO_SAMPLE_RATE = 16000
MAX_PACKET_MS = 100
MAX_REPLACED_MS = 500
DECODE_FAILURE = "Cannot safely recover damaged audio. Try exporting the recording again."


# Bound samples without amplifying quiet recordings or propagating invalid values.
def normalize(audio):
    import numpy as np

    audio = np.nan_to_num(audio, nan=0.0, posinf=0.0, neginf=0.0)
    peak = float(np.max(np.abs(audio))) if audio.size else 0.0
    if peak > 1.0:
        audio /= peak
    return audio


# Only replace one known frame at a time, before resampling to preserve fractional samples.
def silent_frame(packet, previous):
    import av

    if previous is None or not packet.size or not packet.time_base or not packet.duration:
        raise ValueError(DECODE_FAILURE)
    duration = packet.duration * packet.time_base
    if not 0 < duration * 1000 <= MAX_PACKET_MS or duration * previous.sample_rate != previous.samples:
        raise ValueError(DECODE_FAILURE)
    silence = av.AudioFrame(format=previous.format.name, layout=previous.layout.name, samples=previous.samples)
    silence.sample_rate = previous.sample_rate
    level = 128 if previous.format.name in ("u8", "u8p") else 0
    for plane in silence.planes:
        plane.update(bytes([level]) * plane.buffer_size)
    return silence


# Return normalized audio and the total duration of isolated losses in milliseconds.
def decode_audio_for_transcription(audio_path: Path):
    import av
    import numpy as np

    resampler = av.AudioResampler(format="flt", layout="mono", rate=AUDIO_SAMPLE_RATE)
    chunks = []
    previous = None
    replaced_seconds = Fraction(0)
    total_seconds = Fraction(0)
    with av.open(str(audio_path), metadata_errors="ignore") as container:
        if not container.streams.audio:
            raise ValueError("The recording has no audio stream.")
        for packet in container.demux(audio=0):
            try:
                frames = packet.decode()
            except av.error.InvalidDataError:
                silence = silent_frame(packet, previous)
                replaced_seconds += Fraction(silence.samples, silence.sample_rate)
                if replaced_seconds * 1000 > MAX_REPLACED_MS:
                    raise ValueError(DECODE_FAILURE) from None
                # Require a real decoded frame before another repair or end of stream.
                previous = None
                frames = [silence]
            else:
                if frames:
                    previous = frames[-1]
            for frame in frames:
                # Count decoded and replacement samples before resampling rounds the clip length.
                total_seconds += Fraction(frame.samples, frame.sample_rate)
                frame.pts = None
                chunks.extend(part.to_ndarray().ravel() for part in resampler.resample(frame))
        chunks.extend(part.to_ndarray().ravel() for part in resampler.resample(None))
    if not chunks:
        raise ValueError("The recording contains no decodable audio.")
    replaced_ms = 0
    if replaced_seconds:
        if previous is None or replaced_seconds * 100 > total_seconds:
            raise ValueError(DECODE_FAILURE)
        replaced_ms = max(1, round(replaced_seconds * 1000))
    return normalize(np.concatenate(chunks)), replaced_ms
