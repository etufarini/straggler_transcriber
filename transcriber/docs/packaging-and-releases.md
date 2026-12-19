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
   Never move a published tag. Use a new patch release for corrections by default. Removing any
   historical release requires explicit approval for that release and its assets.

## Repeatable release commands

Use Bash with `git`, authenticated `gh`, Python 3.12 or 3.13 and the
[development prerequisites](../../README.md#run-from-source). Run each block
from the repository root in the same shell. Stop on errors. Keep the notes
and downloaded files outside the checkout. The commands below assume the
reviewed release branch has already been pushed.

### Build and collect the candidate

```bash
set -euo pipefail
version=$(node -p "require('./transcriber/desktop/package.json').version")
tag="straggler-transcriber-v$version"
ref="release/$version"
sha=$(git rev-parse HEAD)
test -z "$(git status --porcelain)"
test "$(git ls-remote origin "refs/heads/$ref" | cut -f1)" = "$sha"
out=$(mktemp -d)
echo "$out"
npm --prefix transcriber/desktop ci
bash transcriber/tests/run.sh
npm --prefix transcriber/desktop run clean
gh workflow run packaging.yml --ref "$ref"
gh run list --workflow packaging.yml --commit "$sha"
```

Record the run ID returned by the dispatch. Check that the normal CI workflow
also passed on this exact SHA. A packaging run does not publish any files.

```bash
read -r -p "Packaging run ID: " run
test "$(gh run view "$run" --json headSha --jq .headSha)" = "$sha"
gh run watch "$run" --exit-status
gh run download "$run" -n "release-candidate-$sha" -D "$out/assets"
(cd "$out/assets" && shasum -a 256 -c SHA256SUMS)
ls -l "$out/assets"
```

Expect exactly one Apple silicon DMG, two Ubuntu DEBs (amd64 and arm64)
and one SHA256SUMS. On Linux use `sha256sum` in place of `shasum -a 256`.
Keep the run URL, check results, all digests and the reviewed notes together.

### Verify the macOS download

On Apple silicon, the [packager](../desktop/packaging/macos.py) signs each
native file in the frozen worker, then signs the app with hardened runtime.
The worker uses ad hoc signing without library validation requiring a Team ID.
The outer signature seals the resources. The verifier checks each embedded
native file separately because the worker lives under Resources.
Ad hoc signing provides an integrity check. It does not identify a developer
or provide Apple notarization. Gatekeeper can still block the application.

Run this on the candidate and again with the downloaded public files. Use the
current packaging tools for the corrected 1.0.0 DMG. The original 1.0.0 tag
predates these checks. Set `assets` to the directory containing the files.

```bash
assets="$out/assets"
(cd "$assets" && shasum -a 256 -c SHA256SUMS)
(
  work=$(mktemp -d)
  mkdir "$work/dmg"
  cp "$assets"/Straggler-Transcriber-*-macos-arm64.dmg "$work/dmg/"
  hdiutil verify "$work"/dmg/*.dmg
  node --input-type=module -e '
    import { verifyPackage } from "./transcriber/desktop/packaging/verify-package.mjs";
    verifyPackage(process.argv[1]);
  ' "$work"
)
```

The check mounts the image read-only, runs `codesign --verify --deep --strict`
on the app, verifies embedded signatures and tests the packaged worker and GUI
without model weights. A successful worker check alone cannot establish that
the app resources are sealed. Test a copy installed from the DMG separately.

### Publish the approved files

Save the reviewed text as `$out/notes.md`. Obtain approval for the version,
full SHA and those notes first. Confirm the tag does not exist locally or
remotely. Use only a new tag and only the four files checked above.

```bash
test "$(git rev-parse HEAD)" = "$sha"
test -z "$(git ls-remote --tags origin "refs/tags/$tag")"
git tag -a "$tag" "$sha" -m "Straggler Transcriber $version"
git push origin "refs/tags/$tag"
gh release create "$tag" --verify-tag --target "$sha" --draft \
  --title "Straggler Transcriber $version" --notes-file "$out/notes.md"
gh release upload "$tag" "$out/assets/"*
gh release view "$tag" --json body,assets,isDraft
(cd "$out/assets" && shasum -a 256 *)
```

Compare every GitHub asset name, size and SHA-256 digest with the local files,
including SHA256SUMS. Check the notes and installer URLs. Once they match,
publish and verify the downloads without authentication.

```bash
gh release edit "$tag" --draft=false --latest
mkdir "$out/public"
base="https://github.com/etufarini/straggler_transcriber/releases/download/$tag"
for file in "$out/assets/"*; do
  name=$(basename "$file")
  curl -fsSL "$base/$name" -o "$out/public/$name"
  cmp "$file" "$out/public/$name"
done
(cd "$out/public" && shasum -a 256 -c SHA256SUMS)
```

Repeat the macOS check with `assets="$out/public"`. Update README and Pages
only after verification. Retain the old tag and release for future upgrades.

### Exceptional 1.0.0 packaging correction

The approved exception for 1.0.0 covered only the macOS signature and the
combined checksum file. The signed app came from the verified original DMG at
`e7777be`, using the signing procedure added in `bd3ea70`. Both Linux files
and the annotated tag stayed unchanged. Record the original and corrected
digests in the changelog so users can identify a cached image.

For future corrections publish a new patch release by default. Any exception
needs separate explicit authorization. Retain the original assets and checksums,
verify the corrected package locally, then upload temporary names and compare
GitHub digests before switching filenames. Keep the old assets available for
rollback until the public links and new checksums pass. Never move the tag.

## GitHub Pages

Preview [the static page](../site/index.html) locally. Keep its icon and
screenshot identical to the repository originals. The source links target
`main`, so verify that branch contains the Tauri guide before publishing.
After separate approval, deploy the contents of `transcriber/site/` to the
root of `gh-pages` and select that branch and root in Settings → Pages.
Check the project path `/straggler_transcriber/`, keyboard navigation and
phone layout. Pages deployment and release publication are independent.

For the existing Pages branch, update the download links in README and the
site, update the download expectations in `transcriber/desktop/tests/e2e/site.spec.ts`
and run `bash transcriber/tests/run.sh browser`. Commit and push the reviewed
changes to main. After deployment approval, publish only the static tree,
preserving the previous Pages commit as its parent.

```bash
git fetch origin main gh-pages
test "$(git rev-parse HEAD)" = "$(git rev-parse origin/main)"
tree=$(git rev-parse HEAD:transcriber/site)
pages=$(git commit-tree "$tree" -p origin/gh-pages -m "Publish Transcriber $version website")
git push origin "$pages:refs/heads/gh-pages"
gh run list --branch gh-pages
```

Wait for the deployment for that commit to succeed. Check the [live site](https://etufarini.github.io/straggler_transcriber/),
all installer links and the published checksum file before cleaning up any
approved, fully merged release branches.

[Back to the guide](guide.md)
