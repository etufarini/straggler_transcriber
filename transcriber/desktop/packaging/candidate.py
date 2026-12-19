"""
candidate.py
Stage verified native bundles and check the complete release inventory offline.
"""
import hashlib
import json
from pathlib import Path
import platform
import re
import shutil
import sys
import tomllib

DESKTOP = Path(__file__).resolve().parents[1]
GENERATED = DESKTOP / "packaging/generated"


# Require one stable version across the app, worker and dependency lockfiles.
def version():
    lock = json.loads((DESKTOP / "package-lock.json").read_text())
    rust = DESKTOP / "src-tauri"
    cargo = tomllib.loads((rust / "Cargo.toml").read_text())["package"]
    crates = tomllib.loads((rust / "Cargo.lock").read_text())["package"]
    number = json.loads((DESKTOP / "package.json").read_text())["version"]
    versions = {
        lock["version"], lock["packages"][""]["version"], cargo["version"],
        next(crate["version"] for crate in crates if crate["name"] == cargo["name"]),
        json.loads((rust / "tauri.conf.json").read_text())["version"],
        tomllib.loads((DESKTOP.parent / "engine/pyproject.toml").read_text())["project"]["version"],
    }
    if versions != {number} or not re.fullmatch(r"(?:0|[1-9]\d*)(?:\.(?:0|[1-9]\d*)){2}", number):
        raise ValueError(f"Inconsistent or invalid candidate versions: {number} / {versions}")
    return number


# Keep the release names independent of Tauri's build directory naming.
def inventory(number):
    return {
        ("Darwin", "arm64"): f"Straggler-Transcriber-{number}-macos-arm64.dmg",
        ("Darwin", "x86_64"): f"Straggler-Transcriber-{number}-macos-x86_64.dmg",
        ("Linux", "aarch64"): f"straggler-transcriber_{number}_arm64.deb",
        ("Linux", "x86_64"): f"straggler-transcriber_{number}_amd64.deb",
    }


# Hash the final filenames in a reproducible order without buffering large installers.
def checksums(paths):
    lines = []
    for path in sorted(paths):
        with path.open("rb") as stream:
            digest = hashlib.file_digest(stream, "sha256").hexdigest()
        lines.append(f"{digest}  {path.name}\n")
    return "".join(lines)


# Never overwrite an earlier candidate or guess between stale build outputs.
def stage(number, directory):
    name = inventory(number)[platform.system(), platform.machine()]
    kind = name.split(".")[-1]
    sources = list((GENERATED / "build/release/bundle" / kind).glob(f"*.{kind}"))
    if len(sources) != 1 or number not in sources[0].name or not sources[0].stat().st_size:
        raise ValueError(f"Expected one fresh {kind} for {number}: {sources}")
    directory.mkdir(parents=True)
    target = directory / name
    shutil.copyfile(sources[0], target)
    (directory / "SHA256SUMS").write_text(checksums([target]))


# Recheck each downloaded artifact before assembling the release checksum file.
def assemble(number, inputs, directory):
    expected = set(inventory(number).values())
    packages = []
    for folder in inputs.iterdir():
        files = [entry for entry in folder.iterdir() if entry.name != "SHA256SUMS"]
        if len(files) != 1 or files[0].name not in expected or not files[0].stat().st_size:
            raise ValueError(f"Unexpected candidate in {folder}")
        if (folder / "SHA256SUMS").read_text() != checksums(files):
            raise ValueError(f"Checksum mismatch in {folder}")
        expected.remove(files[0].name)
        packages.extend(files)
    if expected:
        raise ValueError(f"Missing packages: {sorted(expected)}")
    directory.mkdir(parents=True)
    for package in packages:
        shutil.copyfile(package, directory / package.name)
    (directory / "SHA256SUMS").write_text(checksums(directory.iterdir()))


if __name__ == "__main__":
    release = version()
    if sys.argv[1:] == ["stage"]:
        stage(release, GENERATED / "candidate")
    elif sys.argv[1:] == ["assemble"]:
        assemble(release, GENERATED / "artifacts", GENERATED / "release")
    else:
        raise SystemExit("Expected stage or assemble")
