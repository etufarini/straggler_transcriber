"""
test_cohere.py

Exercise both local Cohere presets, anonymous downloads, chunk boundaries and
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
import worker


class CohereTests(unittest.TestCase):
    # The pinned Hub revision resolves offline even without a mutable main reference.
    def test_pinned_cache(self):
        with tempfile.TemporaryDirectory() as root, patch("socket.socket.connect", side_effect=AssertionError):
            cache = Path(root).resolve()
            for model, (revision, _) in cohere.MODELS.items():
                with self.subTest(model=model):
                    snapshot = cache / f"models--CohereLabs--{model}" / "snapshots" / revision
                    for name in cohere.FILES:
                        path = snapshot / name
                        path.parent.mkdir(parents=True, exist_ok=True)
                        path.write_bytes(b"{}")
                    self.assertIsNone(cohere.snapshot_path(model, cache))
                    with patch.dict(cohere.MODELS, {model: (revision, 2)}):
                        self.assertEqual(cohere.snapshot_path(model, cache), snapshot)
                        (snapshot / "tokenizer.json").write_text("{broken")
                        self.assertIsNone(cohere.snapshot_path(model, cache))
                        (snapshot / "tokenizer.json").write_text("{}")
                        (snapshot / "alignment_tokenizer/tokenizer.json").unlink()
                        self.assertIsNone(cohere.snapshot_path(model, cache))

    # Missing assets must never trigger implicit authenticated network requests.
    def test_explicit_download(self):
        with tempfile.TemporaryDirectory() as root, patch("huggingface_hub.snapshot_download", side_effect=[root,root,[],root]) as fetch:
            with self.assertRaises(FileNotFoundError):
                worker.execute(dict(action="transcribe", cacheDir=root, id=1, preset="Standard"), io.StringIO())
            self.assertTrue(fetch.call_args.kwargs["local_files_only"])
            with self.assertRaisesRegex(RuntimeError, "incomplete"):
                cohere.snapshot_path("cohere-transcribe-2.0-nano", Path(root), report=Mock())
            options = fetch.call_args.kwargs
            self.assertFalse(options["local_files_only"])
            self.assertIs(options["token"], False)
            self.assertEqual(options["revision"], cohere.MODELS["cohere-transcribe-2.0-nano"][0])
            self.assertEqual(set(options["allow_patterns"]), set(cohere.FILES))

    # The desktop must preserve the operation id and selected language for High Accuracy.
    def test_high_worker(self):
        with tempfile.TemporaryDirectory() as root:
            media = Path(root) / "sample file.mp4"
            media.touch()
            request = dict(version=1, id=8, cacheDir=root, input=str(media),
                           action="transcribe", preset="High Accuracy", language="en")
            output = io.StringIO()
            with patch.object(cohere, "snapshot_path", return_value=Path(root)), \
                 patch.object(worker, "decode_audio_for_transcription", return_value=(np.ones(worker.AUDIO_SAMPLE_RATE * 3), 0)), \
                 patch.object(cohere, "transcribe", return_value="example") as infer:
                self.assertEqual(worker.execute(request, output), {"text": "example", "duration": 3})
                self.assertEqual(infer.call_args.args[2], "en")
                self.assertEqual(json.loads(output.getvalue())["id"], 8)

    # Verify all configured codes against the installed processor without fetching a snapshot.
    def test_language_prompts(self):
        from transformers.models.cohere_asr_v2.processing_cohere_asr_v2 import LANGUAGES

        self.assertEqual(set(cohere.LANGUAGES), LANGUAGES | {"auto"})
        _, _, _, extractor = cohere.runtime()
        processor = Mock()
        processor.feature_extractor = extractor()
        processor.apply_transcription_request.return_value = {"audio_chunk_index": [(0, None)]}
        processor.decode.return_value = ["example"]
        with tempfile.TemporaryDirectory() as root, patch.object(cohere, "load_model", return_value=(processor, Mock())):
            media = Path(root) / "language test.mp4"
            media.touch()
            request = dict(version=1, id=1, cacheDir=root, input=str(media),
                           action="transcribe", preset="Standard")
            for code in cohere.LANGUAGES:
                with self.subTest(language=code):
                    worker.validate_request(dict(request, language=code))
                    cohere.transcribe(np.ones(16000, dtype=np.float32), media, code, None, None)
                    prompt = processor.apply_transcription_request.call_args.kwargs
                    self.assertEqual(prompt["language"], None if code == "auto" else code)
                    self.assertEqual(prompt["transcript_mode"], "verbatim")
            for invalid in [None, "invalid", "", ["it"]]:
                with self.assertRaises(ValueError):
                    worker.validate_request(dict(request, language=invalid))

    # Real torch tensors exercise one-at-a-time generation and silent chunks.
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
