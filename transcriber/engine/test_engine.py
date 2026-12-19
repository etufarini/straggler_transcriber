"""
test_engine.py

Check worker boundaries, local cache completeness and audio normalization without
model weights, network requests, GPU hardware or personal configuration.
"""
import io
import json
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

import numpy as np

import transcription_core as core
import worker


class EngineTests(unittest.TestCase):
    # Build an isolated, valid envelope shared by protocol boundary cases.
    def request(self, directory, action="inspect"):
        return {"version": 1, "id": 1, "action": action, "cacheDir": str(directory), "preset": "Standard", "language": "it"}

    # Silence and non-finite amplitudes must produce finite, bounded float audio.
    def test_decoding_normalizes_invalid_samples(self):
        audio = core.normalize(np.array([np.nan, np.inf, -4, 2]))
        np.testing.assert_array_equal(audio, [0, 0, -1, 0.5])

    # Decode real codec/container bytes to catch incompatible PyAV APIs without weights.
    def test_real_mp3_and_mp4_decode_to_finite_mono_16khz(self):
        import av

        with tempfile.TemporaryDirectory() as temporary:
            for extension, codec, rate, layout in (("mp3", "mp3", 44100, "mono"), ("mp4", "aac", 48000, "stereo")):
                with self.subTest(extension=extension):
                    path = Path(temporary) / f"tone.{extension}"
                    tone = (np.sin(np.arange(rate // 4) * (2 * np.pi * 440 / rate)) * 8192).astype(np.int16)
                    samples = tone.reshape(1, -1) if layout == "mono" else np.stack([tone, tone // 2])
                    with av.open(str(path), mode="w") as container:
                        stream = container.add_stream(codec, rate=rate)
                        stream.codec_context.layout = layout
                        frame = av.AudioFrame.from_ndarray(samples, format="s16p", layout=layout)
                        frame.sample_rate = rate
                        for packet in stream.encode(frame):
                            container.mux(packet)
                        for packet in stream.encode(None):
                            container.mux(packet)
                    audio = core.decode_audio_for_transcription(path)
                    self.assertEqual(audio.dtype, np.float32)
                    self.assertEqual(audio.ndim, 1)
                    self.assertTrue(np.isfinite(audio).all())
                    self.assertGreater(len(audio), core.AUDIO_SAMPLE_RATE // 5)
                    self.assertLess(len(audio), core.AUDIO_SAMPLE_RATE // 2)
                    self.assertGreater(float(np.max(np.abs(audio))), 0.05)
                    self.assertLessEqual(float(np.max(np.abs(audio))), 1.0)

    # Inspection cannot initialize weights or download models, even with a missing cache.
    def test_inspection_and_protocol_output(self):
        with tempfile.TemporaryDirectory() as temporary, patch("socket.socket.connect", side_effect=AssertionError("Network forbidden")):
            output = io.StringIO()
            result = worker.execute(self.request(Path(temporary)), output)
            self.assertEqual(result["models"], {"Standard": False, "High Accuracy": False})
            self.assertEqual(output.getvalue(), "")
            worker.emit(output, 1, "result", text="caffè\nsecond line")
            self.assertEqual(len(output.getvalue().splitlines()), 1)
            self.assertEqual(json.loads(output.getvalue())["text"], "caffè\nsecond line")

    # Invalid envelopes and paths fail before any inference library is invoked.
    def test_request_validation(self):
        with tempfile.TemporaryDirectory() as temporary:
            request = self.request(Path(temporary))
            self.assertEqual(worker.validate_request(request), request)
            for patch_value in ({"version": 2}, {"id": True}, {"cacheDir": "relative"}, {"action": "unknown"}):
                with self.assertRaises(ValueError):
                    worker.validate_request({**request, **patch_value})
            with self.assertRaises(ValueError):
                worker.validate_request({**request, "action": "transcribe", "input": str(Path(temporary) / "missing.mp3")})


if __name__ == "__main__":
    unittest.main()
