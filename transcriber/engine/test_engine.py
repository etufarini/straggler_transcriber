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


# Generate synthetic media with real codecs so packet timing comes from the container.
def write_tone(path, codec, rate, layout, samples_count):
    import av

    tone = (np.sin(np.arange(samples_count) * (2 * np.pi * 440 / rate)) * 8192).astype(np.int16)
    samples = tone.reshape(1, -1) if layout == "mono" else np.stack([tone, tone // 2])
    with av.open(str(path), mode="w") as container:
        stream = container.add_stream(codec, rate=rate)
        stream.codec_context.layout = layout
        frame = av.AudioFrame.from_ndarray(samples, format="s16p", layout=layout)
        frame.sample_rate = rate
        frame.pts = 0
        for packet in stream.encode(frame):
            container.mux(packet)
        for packet in stream.encode(None):
            container.mux(packet)


# Zero only the chosen AAC payloads, keeping the MP4 timing and the original bytes intact.
def damage_packets(original, indices):
    import av

    with av.open(io.BytesIO(original)) as container:
        offsets = [(packet.pos, packet.size) for packet in container.demux(audio=0) if packet.size]
    data = bytearray(original)
    for index in indices:
        pos, size = offsets[index]
        data[pos:pos + size] = bytes(size)
    return data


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
        with tempfile.TemporaryDirectory() as temporary:
            for extension, codec, rate, layout in (("mp3", "mp3", 44100, "mono"), ("mp4", "aac", 48000, "stereo")):
                with self.subTest(extension=extension):
                    path = Path(temporary) / f"tone.{extension}"
                    write_tone(path, codec, rate, layout, rate // 4)
                    audio, replaced_ms = core.decode_audio_for_transcription(path)
                    self.assertEqual(replaced_ms, 0)
                    self.assertEqual(audio.dtype, np.float32)
                    self.assertEqual(audio.ndim, 1)
                    self.assertTrue(np.isfinite(audio).all())
                    self.assertGreater(len(audio), core.AUDIO_SAMPLE_RATE // 5)
                    self.assertLess(len(audio), core.AUDIO_SAMPLE_RATE // 2)
                    self.assertGreater(float(np.max(np.abs(audio))), 0.05)
                    self.assertLessEqual(float(np.max(np.abs(audio))), 1.0)

    # Damage AAC payloads without changing MP4 timing or relying on a personal recording.
    def test_isolated_audio_loss(self):
        with tempfile.TemporaryDirectory() as temporary:
            path = Path(temporary) / "damaged audio.mp4"
            write_tone(path, "aac", 48000, "stereo", 144 * 1024)
            clean, _ = core.decode_audio_for_transcription(path)
            original = path.read_bytes()
            damaged = damage_packets(original, [61])
            path.write_bytes(damaged)
            request = dict(self.request(temporary, "transcribe"), input=str(path))
            with patch.object(worker.cohere_engine, "snapshot_path", return_value=Path(temporary)), \
                    patch.object(worker.cohere_engine, "transcribe", return_value="example") as infer:
                result = worker.execute(request, io.StringIO())
            audio = infer.call_args.args[0]
            self.assertEqual(result, {"text": "example", "duration": 3, "replacedAudioMs": 21})
            self.assertEqual(path.read_bytes(), damaged)
            self.assertEqual(len(audio), len(clean))
            # Packet zero is encoder priming. Exclude resampler filter edges from silence checks.
            start = 60 * 1024 // 3
            np.testing.assert_array_equal(audio[start + 32:start + 300], 0)
            self.assertGreater(np.max(np.abs(audio[start + 1024:])), 0.05)

            for indices in ([1], [-1], [61, 62], [61, 90]):
                with self.subTest(damage=indices), self.assertRaisesRegex(ValueError, "Cannot safely recover"):
                    path.write_bytes(damage_packets(original, indices))
                    core.decode_audio_for_transcription(path)

    # At 48 kHz, 100 AAC frames resample to a non-integer number of 16 kHz samples.
    def test_one_percent_loss_before_resampling(self):
        with tempfile.TemporaryDirectory() as temporary:
            path = Path(temporary) / "threshold.mp4"
            for frames in (99, 100, 101):
                with self.subTest(frames=frames):
                    write_tone(path, "aac", 48000, "mono", frames * 1024)
                    path.write_bytes(damage_packets(path.read_bytes(), [50]))
                    if frames == 99:
                        with self.assertRaisesRegex(ValueError, "Cannot safely recover"):
                            core.decode_audio_for_transcription(path)
                    else:
                        _, replaced_ms = core.decode_audio_for_transcription(path)
                        self.assertEqual(replaced_ms, 21)

    # Eight 64 ms packets stay below one percent of this clip but exceed the absolute cap.
    def test_cumulative_audio_loss(self):
        with tempfile.TemporaryDirectory() as temporary:
            path = Path(temporary) / "long.mp4"
            write_tone(path, "aac", 16000, "mono", 850 * 1024)
            original = path.read_bytes()
            path.write_bytes(damage_packets(original, range(100, 800, 100)))
            _, replaced_ms = core.decode_audio_for_transcription(path)
            self.assertEqual(replaced_ms, 448)
            path.write_bytes(damage_packets(original, range(100, 801, 100)))
            with self.assertRaisesRegex(ValueError, "Cannot safely recover"):
                core.decode_audio_for_transcription(path)

    # A missing or implausible duration must never control a silence allocation.
    def test_rejects_uncertain_audio_duration(self):
        import av
        from fractions import Fraction

        frame = av.AudioFrame(format="fltp", layout="stereo", samples=1024)
        frame.sample_rate = 48000
        packet = av.Packet(b"invalid")
        packet.time_base = Fraction(1, 48000)
        for duration in (0, -1, 1023, 10**12):
            packet.duration = duration
            with self.subTest(duration=duration), self.assertRaisesRegex(ValueError, "Cannot safely recover"):
                core.silent_frame(packet, frame)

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
