# Desktop packaging

Build on the intended operating system/architecture after source setup:

```bash
npm --prefix transcriber/desktop run bundle
```

The wrapper freezes the worker with the pinned repository Python environment,
copies licenses/dependency provenance and builds Tauri with that complete resource
tree. The onedir layout avoids a second bootstrap process and repeated extraction.
The app finds the worker via native resources, independently of the working
directory; installed startup needs no Python, pip, Node or Rust from PATH.
Never distribute a plain `tauri build` output without the prepared engine.

Outputs are under `transcriber/desktop/packaging/generated/`:

- `engine-build/dist/transcriber-engine/`: frozen worker and required libraries.
- `build/release/bundle/deb/`: Linux Debian package.
- `build/release/bundle/dmg/` contains the macOS disk image. The signed app
  in `build/release/bundle/macos/` is the input to the disk image. Archive a
  previous image before rebuilding. Use a fresh checkout for release builds.

`npm run bundle -- --debug` creates a debug candidate under `build/debug/` for
local verification. Preparation verifies the real worker using a temporary cache,
minimal system PATH and no models. Package verification extracts a Debian payload
or mounts the macOS DMG read-only, runs its included worker and checks the GUI's embedded
assets/dynamic loader. Package candidates can be hundreds of megabytes because
Python, media codecs and inference libraries are included; models are additional.

The optional `packaging.yml` workflow creates native candidates and retains them
as artifacts. macOS support must be validated on a Mac; Linux checks do not prove
Mac compatibility. Production signing/notarization and OS picker permissions
require the platform tools and credentials. No App Store variant is introduced.

Local packaging never publishes a release. Preserve older releases.
Approve an exact version, commit SHA and notes before publishing a Tauri release.


See the [release checklist](releases.md#release-checklist) before publishing.

[Back to the guide](../guide.md)
