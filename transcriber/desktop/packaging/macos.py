"""
macos.py
Sign the frozen engine and app before creating the macOS disk image.
"""
from pathlib import Path
import subprocess
import sys
import tempfile


# Stop on any signing or verification error before the installer is staged.
def run(*arguments):
    subprocess.run(arguments, check=True)


# PyInstaller includes extensionless tools and multiple copies of the Python runtime.
def native_files(app):
    engine = app / "Contents/Resources/engine"
    worker = engine / "transcriber-engine"
    if not worker.is_file():
        raise ValueError("Missing frozen worker")
    for path in sorted(engine.rglob("*")):
        if path.is_symlink() or not path.is_file():
            continue
        with path.open("rb") as stream:
            magic = stream.read(4)
        if magic in (b"\xcf\xfa\xed\xfe", b"\xca\xfe\xba\xbe", b"\xca\xfe\xba\xbf"):
            yield path


# Check the engine explicitly because the app seal treats Resources as data.
def verify(app):
    run("codesign", "--verify", "--deep", "--strict", app)
    binaries = list(native_files(app))
    if app / "Contents/Resources/engine/transcriber-engine" not in binaries:
        raise ValueError("Expected a native macOS worker")
    for binary in binaries:
        run("codesign", "--verify", "--strict", binary)
    print(f"Verified the app and {len(binaries)} native engine files.")


# Sign from the inside out. Ad hoc workers load libraries without a shared Team ID.
def package(app, image):
    for binary in native_files(app):
        run("codesign", "--force", "--sign", "-", binary)
    run("codesign", "--force", "--sign", "-", "--options", "runtime", app)
    verify(app)
    image.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory() as temporary:
        stage = Path(temporary)
        run("ditto", app, stage / app.name)
        (stage / "Applications").symlink_to("/Applications")
        run("hdiutil", "create", "-volname", app.stem, "-srcfolder", stage,
            "-format", "UDZO", image)
    run("hdiutil", "verify", image)


if __name__ == "__main__":
    if len(sys.argv) == 2:
        verify(Path(sys.argv[1]))
    else:
        package(Path(sys.argv[1]), Path(sys.argv[2]))
