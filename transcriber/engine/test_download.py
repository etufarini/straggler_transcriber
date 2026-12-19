"""
test_download.py
Exercise the installed Hub's real snapshot aggregation with synthetic file transfers.
"""
import io
import json
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

import cohere_engine as cohere
import worker


class DownloadTests(unittest.TestCase):
    # The dry run must exclude cached files. The network counter may differ from
    # bytes on disk and a resumed prefix must not inflate the remaining-time estimate.
    def simulate(self, root, size=100, truncated=False):
        from huggingface_hub import DryRunFileInfo
        from huggingface_hub.utils import build_hf_headers

        model = worker.PRESETS["Standard"]["model"]
        revision = cohere.MODELS[model][0]
        snapshot = root / f"models--CohereLabs--{model}" / "snapshots" / revision
        for name in cohere.FILES:
            if name != "model.safetensors":
                path = snapshot / name
                path.parent.mkdir(parents=True, exist_ok=True)
                path.write_bytes(b"{}")
        output = io.StringIO()
        transfers = []

        # Keep the actual Hub progress adapters, replacing only file transport.
        def fetch(repo_id, *, filename, dry_run, tqdm_class, token, **kwargs):
            self.assertEqual(repo_id, f"CohereLabs/{model}")
            self.assertIs(token, False)
            self.assertNotIn("authorization", build_hf_headers(token=token))
            weight = filename == "model.safetensors"
            if dry_run:
                return DryRunFileInfo(filename=filename, file_size=size if weight else 2, will_download=weight,
                                      is_cached=not weight, local_path=str(snapshot / filename), commit_hash=revision)
            path = snapshot / filename
            if weight:
                transfers.append(filename)
                bar = tqdm_class(total=size, initial=20)
                bar.update_transfer(15)
                bar.update(30)
                bar.update(50)
                path.write_bytes(b"x" * (99 if truncated else 100))
            return str(path)

        request = dict(action="download", preset="Standard", id=17, cacheDir=str(root))
        with (patch.dict(cohere.MODELS, {model: (revision, 100)}),
              patch.dict("os.environ", {"HF_TOKEN": "synthetic-expired-token"}),
              patch("socket.socket.connect", side_effect=AssertionError("Network forbidden")),
              patch("huggingface_hub.constants.HF_HUB_DISABLE_IMPLICIT_TOKEN", False),
              patch("huggingface_hub.utils._headers.get_token", side_effect=RuntimeError("Expired")) as credentials,
              patch("huggingface_hub._snapshot_download.read_tree_cache", return_value=dict.fromkeys(cohere.FILES)),
              patch("huggingface_hub._snapshot_download.hf_hub_download", side_effect=fetch),
              patch("download_progress.monotonic", side_effect=[0, 0, 0.1, 3, 5])):
            self.assertEqual(worker.execute(request, output), {"available": True})
            self.assertEqual(worker.execute(request, io.StringIO()), {"available": True})
            self.assertEqual(transfers, ["model.safetensors"])
            credentials.assert_not_called()
        return [json.loads(line) for line in output.getvalue().splitlines()]

    # Validate phases, identities, throttling and the distinction between disk and network.
    def test_progress(self):
        with tempfile.TemporaryDirectory() as root:
            events = self.simulate(Path(root))
            self.assertTrue(all(event["id"] == 17 for event in events))
            self.assertEqual([event["phase"] for event in events],
                             ["preparing", "downloading", "downloading", "downloading", "verifying"])
            self.assertEqual([event["percent"] for event in events], [None, 20, 50, 100, None])
            self.assertEqual(events[2]["bytesPerSecond"], 5)
            self.assertEqual(events[2]["secondsLeft"], 5)
            self.assertEqual(events[2]["totalBytes"], 100)

    # Byte counts remain useful even if metadata lacks a reliable denominator.
    def test_unknown_total(self):
        with tempfile.TemporaryDirectory() as root:
            events = self.simulate(Path(root), size=None)
            self.assertTrue(all(event["percent"] is None for event in events))
            self.assertEqual(events[2]["completedBytes"], 50)
            self.assertIsNone(events[2]["secondsLeft"])

    # Even 100 percent cannot make a truncated file available.
    def test_truncated(self):
        with tempfile.TemporaryDirectory() as root, self.assertRaisesRegex(RuntimeError, "Incomplete model file"):
            self.simulate(Path(root), truncated=True)
