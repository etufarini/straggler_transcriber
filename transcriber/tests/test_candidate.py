"""
test_candidate.py
Exercise package inventory and checksums with small synthetic artifacts.
"""
import importlib.util
from pathlib import Path
import tempfile
import unittest

source = Path(__file__).resolve().parents[1] / "desktop/packaging/candidate.py"
spec = importlib.util.spec_from_file_location("candidate", source)
candidate = importlib.util.module_from_spec(spec)
spec.loader.exec_module(candidate)


class CandidateTest(unittest.TestCase):
    # Every platform is required and a changed package must invalidate the job.
    def test_inventory(self):
        number = candidate.version()
        names = candidate.inventory(number)
        self.assertEqual(set(names), {("Darwin", "arm64"), ("Linux", "aarch64"), ("Linux", "x86_64")})
        with tempfile.TemporaryDirectory() as temporary:
            folder = Path(temporary)
            inputs = folder / "artifacts"
            release = folder / "release"
            for index, name in enumerate(names.values()):
                package = inputs / str(index) / name
                package.parent.mkdir(parents=True)
                package.write_bytes(b"abc")
                digest = "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad"
                (package.parent / "SHA256SUMS").write_text(f"{digest}  {name}\n")
                if index == len(names) - 2:
                    with self.assertRaisesRegex(ValueError, "Missing packages"):
                        candidate.assemble(number, inputs, release)
            package.write_bytes(b"changed")
            with self.assertRaisesRegex(ValueError, "Checksum mismatch"):
                candidate.assemble(number, inputs, release)
            package.write_bytes(b"abc")
            candidate.assemble(number, inputs, release)
            self.assertEqual((release / "SHA256SUMS").read_text().splitlines(),
                             [f"{digest}  {name}" for name in sorted(names.values())])


if __name__ == "__main__":
    unittest.main()
