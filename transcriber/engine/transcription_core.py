"""
transcription_core.py
Decode the first audio stream to the mono waveform required by Cohere.
"""
from pathlib import Path

AUDIO_SAMPLE_RATE = 16000


# Bound samples without amplifying quiet recordings or propagating invalid values.
def normalize(audio):
    import numpy as np

    audio = np.nan_to_num(audio, nan=0.0, posinf=0.0, neginf=0.0)
    peak = float(np.max(np.abs(audio))) if audio.size else 0.0
    if peak > 1.0:
        audio /= peak
    return audio


# Reset container timestamps and flush the resampler to keep the end of the clip.
def decode_audio_for_transcription(audio_path: Path):
    import av
    import numpy as np

    resampler = av.AudioResampler(format="flt", layout="mono", rate=AUDIO_SAMPLE_RATE)
    chunks = []
    with av.open(str(audio_path), metadata_errors="ignore") as container:
        if not container.streams.audio:
            raise ValueError("The recording has no audio stream.")
        for frame in container.decode(audio=0):
            frame.pts = None
            chunks.extend(part.to_ndarray().ravel() for part in resampler.resample(frame))
        chunks.extend(part.to_ndarray().ravel() for part in resampler.resample(None))
    if not chunks:
        raise ValueError("The recording contains no decodable audio.")
    return normalize(np.concatenate(chunks))
