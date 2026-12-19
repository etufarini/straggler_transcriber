# Packaging and releases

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
- `build/release/bundle/dmg/` contains the macOS disk image. The intermediate
  app in `bundle/macos/` can be removed by a DMG-only build.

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

## Release checklist

1. Prepare a `release/X.Y.Z` branch from reviewed development work. Align npm,
   Cargo, Tauri and Python versions, update both lockfiles and draft the
   [changelog](CHANGELOG.md). Record the full candidate commit SHA.
2. Run the complete checks on that commit. Dispatch **Optional desktop packages**
   on the same ref. The workflow builds on Ubuntu x86-64 and ARM64 plus macOS
   Apple silicon. Each native job verifies its installed layout and
   stages a named installer and checksum. The inventory job verifies all three
   before producing `release-candidate-<sha>` with one combined `SHA256SUMS`.
3. Extract the artifact into an empty directory. Verify it there with
   `shasum -a 256 -c SHA256SUMS` on macOS or `sha256sum -c SHA256SUMS` on Linux.
   Inspect licenses, provenance and dynamic dependencies. Test install, launch,
   file permissions, export, upgrade and removal on the target systems.
   Record real inference and hardware diagnostics separately.
4. Draft release notes with changes, platform requirements, package links,
   checksums, model sizes, signing and notarization status, known limitations
   and any unverified behavior. Get approval for the exact version, full SHA
   and notes before creating the annotated `straggler-transcriber-vX.Y.Z` tag
   and GitHub Release. Attach only the reviewed installers and checksum file.
5. Verify the public assets before adding download links to README and Pages.
   Never move a published tag or replace an installer in place. Removing any
   historical release requires explicit approval for that release and its assets.

## GitHub Pages

Preview [the static page](../site/index.html) locally. Keep its icon and
screenshot identical to the repository originals. The source links target
`main`, so verify that branch contains the Tauri guide before publishing.
After separate approval, deploy the contents of `transcriber/site/` to the
root of `gh-pages` and select that branch and root in Settings → Pages.
Check the project path `/straggler_transcriber/`, keyboard navigation and
phone layout. Pages deployment and release publication are independent.

[Back to the guide](guide.md)
