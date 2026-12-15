"""
test_cohere.py

Exercise the local High preset, anonymous downloads, chunk boundaries and
cancellation with synthetic files and no model weights.
"""
import io
import json
from pathlib import Path
import tempfile
import unittest
from unittest.mock import Mock, patch

import numpy as np

import cohere_engine as cohere
import transcription_core as core
import worker


class CohereTests(unittest.TestCase):
    # The pinned Hub revision resolves offline even without a mutable main reference.
    @patch.object(cohere, "INTEL_MAC", False)
    def test_pinned_cache(self):
        with tempfile.TemporaryDirectory() as root, patch("socket.socket.connect", side_effect=AssertionError):
            cache = Path(root)
            snapshot = cache / "models--CohereLabs--cohere-transcribe-2.0" / "snapshots" / cohere.REVISION
            for name in cohere.FILES:
                path = snapshot / name
                path.parent.mkdir(parents=True, exist_ok=True)
                path.write_bytes(b"{}")
            self.assertIsNone(core.local_model_path(cohere.MODEL, cache))
            with patch.object(cohere, "WEIGHT_BYTES", 2):
                self.assertEqual(core.local_model_path(cohere.MODEL, cache), snapshot)
                (snapshot / "alignment_tokenizer/tokenizer.json").unlink()
                self.assertIsNone(core.local_model_path(cohere.MODEL, cache))

    # Missing assets must never trigger implicit authenticated network requests.
    @patch.object(cohere, "INTEL_MAC", False)
    def test_explicit_download(self):
        with tempfile.TemporaryDirectory() as root, patch("huggingface_hub.snapshot_download", return_value=root) as fetch:
            with self.assertRaises(FileNotFoundError):
                core.transcribe(Path("a.mp4"), "it", None, cohere.MODEL, "verbatim", Path(root), True)
            self.assertTrue(fetch.call_args.kwargs["local_files_only"])
            with self.assertRaisesRegex(RuntimeError, "incomplete"):
                core.download_missing_models([cohere.MODEL], Path(root))
            options = fetch.call_args.kwargs
            self.assertFalse(options["local_files_only"])
            self.assertIs(options["token"], False)
            self.assertEqual(options["revision"], cohere.REVISION)
            self.assertEqual(set(options["allow_patterns"]), set(cohere.FILES))

    # The desktop must preserve the operation id and selected language for High.
    @unittest.skipIf(cohere.INTEL_MAC, "High uses Whisper on Intel macOS")
    def test_high_worker(self):
        with tempfile.TemporaryDirectory() as root:
            media = Path(root) / "sample file.mp4"
            media.touch()
            request = dict(version=1, id=8, cacheDir=root, input=str(media),
                           action="transcribe", preset="High", language="en")
            output = io.StringIO()
            with patch.object(cohere, "snapshot_path", return_value=Path(root)), \
                 patch.object(core, "decode_audio_for_transcription", return_value=np.ones(10)), \
                 patch.object(cohere, "transcribe", return_value="example") as infer:
                self.assertEqual(worker.execute(request, output), {"text": "example"})
                self.assertEqual(infer.call_args.args[2], "en")
                self.assertEqual(json.loads(output.getvalue())["id"], 8)

    # Real torch tensors exercise one-at-a-time generation and silent chunks.
    @unittest.skipIf(cohere.INTEL_MAC, "No supported PyTorch wheel")
    def test_chunk_progress_and_cancellation(self):
        torch, _, _, extractor = cohere.runtime()
        processor = Mock()
        processor.feature_extractor = extractor()
        processor.apply_transcription_request.return_value = {"audio_chunk_index": [(0, None)]}
        processor.decode.side_effect = [["First"], ["Second"]]
        model = Mock()
        progress = []
        audio = np.zeros(75 * 16000, dtype=np.float32)
        audio[:16000] = audio[-16000:] = 1
        with patch.object(cohere, "load_model", return_value=(processor, model)):
            result = cohere.transcribe(audio, Path("."), "it", None, progress.append)
            self.assertEqual(result, "First\nSecond")
            self.assertEqual(model.generate.call_count, 2)
            self.assertEqual(progress, [0, 40, 80, 100])
            self.assertTrue(torch.is_grad_enabled())
            with self.assertRaises(InterruptedError):
                cohere.transcribe(audio, Path("."), "it", lambda: True, None)
            self.assertEqual(model.generate.call_count, 2)
