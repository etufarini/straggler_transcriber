# Desktop development

Use this page for commands and test contracts. The
[user and developer guide](../docs/guide.md) covers behavior, storage,
architecture, troubleshooting and packaging.

Keep React composition, features, domain data and the typed desktop service
separate. Rust owns native validation, storage and the lifetime of its Python
children. The Python worker owns inference and local model-cache inspection.

## Setup and commands

From the repository root:

```bash
npm --prefix transcriber/desktop ci
npm --prefix transcriber/desktop run desktop
```

The install hook creates `transcriber/engine/.venv` and installs
`engine/requirements.lock` with hash checks and binary wheels. It uses an existing
Python 3.12 or 3.13, preferring 3.12. `TRANSCRIBER_PYTHON` accepts an explicit
interpreter path during installation. No toolchain, system package or model is
installed automatically. Python runs as an internal child, never an HTTP service.

Run these commands from `transcriber/desktop`:

| Command | Purpose |
| --- | --- |
| `npm run desktop` | Start Vite and the native Tauri application |
| `npm run clean` | Remove only the repository's Rust `src-tauri/target` |
| `npm run dev` | Open a loopback browser preview with native actions unavailable |
| `npm run build` | Check TypeScript and build production assets |
| `npm run bundle` | Freeze Python, build Tauri, and verify the actual native package |
| `npm run format:check` | Check source formatting |
| `npm run lint` | Check frontend and JavaScript tooling |
| `npm run typecheck` | Check TypeScript without building |
| `npm test` | Run frontend domain tests |
| `npm run test:runtime` | Run Rust process/storage tests without WebKit |
| `npm run test:e2e` | Run renderer flows in WebKit |
| `npm run test:native` | Build and exercise the actual window with a fake worker |

## Build artifacts

After final validation, close development processes and run:

```bash
npm --prefix transcriber/desktop run clean
```

Cleanup deliberately ignores an external `CARGO_TARGET_DIR` and removes only
`src-tauri/target`. Preserve `packaging/generated`, test evidence, models, `.venv`
and user data. Packaging uses `packaging/generated/build` independently of normal
native tests and cleanup. Debug builds use limited debug information and no
incremental compilation; rebuilding after cleanup takes longer.

## Test suites

Use `bash transcriber/tests/run.sh` from the repository root. Add a suite name to
focus checks. All ordinary checks need no models, GPU or inference service.

| Suite | Checks |
| --- | --- |
| `common` | Bash syntax/ShellCheck, Python source syntax, production fixture exclusion and Git-based CI scope tests |
| `frontend` | Format, lint, TypeScript/build and frontend unit tests |
| `runtime` | Python engine tests, rustfmt, denied Clippy warnings and Rust integration tests |
| `browser` | WebKit renderer interactions with labelled fake services |
| `native` | Native Clippy and the actual window, IPC, isolated transcript history, exports and owned child cleanup |
| `packaging` | Build/import the real frozen worker outside the source tree |
| `all` | Common, frontend, runtime, browser and native checks |

Frontend/browser checks need no Rust libraries. Runtime checks need the Python
environment created by `npm ci`, Rust and the host linker, but no WebKit. Native
checks require the host Tauri prerequisites and a display. Headless Linux uses
`xvfb-run` and a private D-Bus session when installed. Explicit `native` fails if
neither is available; `all` reports a skip. CI always supplies a display.

Install WebKit explicitly before browser checks, from this directory:

```bash
npm exec -- playwright install webkit
```

Install any Playwright system dependencies explicitly during development setup.
The runner never installs system packages. CI retains browser/native failure
evidence under `test-results/` and uses three jobs: shared Linux renderer checks,
native Linux and native macOS. Native tests run the copied application from a
temporary directory. Real OS file-picker interaction, macOS signing/permissions
and actual transcription remain platform/integration checks.

### CI scope

Each job checks the diff before installing dependencies. For changes limited to
`AGENTS.md`, the root and desktop READMEs and Markdown under `transcriber/docs/`,
only the shared Linux job runs the common checks. The same applies to adding
or removing the exact `/.local-delegation.json` rule in the root `.gitignore`
with or without the standard comment and blank line. The three jobs still
start in parallel, so native runners incur checkout and selection time.

Preview a committed diff from the repository root with
`python3 -I transcriber/tests/ci_scope.py --base "$(git rev-parse origin/main)"`.
PRs compare the test merge with its base. Pushes compare against the previous
main tip. Manual runs, missing history and unknown changes run all three suites.
The isolated Git fixture in `common` checks mixed changes and rule content that
path filters cannot distinguish. It adds no jobs or native launches.

The native smoke test waits for Start transcription to become available after
saving settings over IPC before checking the resulting transcript and exports.

## Worker and fixture contracts

`engine/presets.json` and `engine/languages.json` define the preset and language
choices used by Python, native validation and the frontend. The frozen engine
includes both files. The worker reads one JSON line from stdin, limited to 64 KiB. It emits
version 1 JSON lines with operation `id` and `event` (`progress`, `result`, `error`).
Messages are limited to 32 MiB. Stdout carries protocol messages and Rust retains
bounded stderr diagnostics. Inspection has a 30-second deadline. Inference and
downloads remain cancellable with no fixed time limit. After a validated result,
Rust allows 30 seconds for a transcription worker to exit and five seconds for
other operations. It retains and reaps the owned child on every exit path.

Automatic saving and history require one valid transcript and a clean exit.
If Rust has to kill the transcription worker after the deadline, it checks the
exit signal and drains stdout before offering the text for manual review.
Only Rust can set `workerExitTimedOut`. Cancellation, unexpected exits and extra
protocol messages still fail the operation.

Download events use `preparing`, `downloading` and `verifying`. The middle phase
reports `completedBytes` and nullable `totalBytes`, `percent`, `bytesPerSecond`
and `secondsLeft`. The pinned Hub exposes separate aggregate counters for
network and reconstructed bytes. Test both on upgrades. Only a successful
terminal result and local inspection can mark the model available.

Tests use temporary user directories and fake workers. Browser fixtures load only
when Vite serves an explicit scenario; release assets exclude them. Preview URLs:

```text
http://127.0.0.1:1420/?scenario=ready
http://127.0.0.1:1420/?scenario=missing
http://127.0.0.1:1420/?scenario=transfer
http://127.0.0.1:1420/?scenario=unknown-size
http://127.0.0.1:1420/?scenario=incomplete
http://127.0.0.1:1420/?scenario=slow
http://127.0.0.1:1420/?scenario=failure
http://127.0.0.1:1420/?scenario=exit-timeout
http://127.0.0.1:1420/?scenario=save-error
http://127.0.0.1:1420/?scenario=archive-error
```

All are labelled simulations. They do not prove inference quality or native
dialog behavior. Python tests exercise actual local Hub snapshot resolution,
normalization and decoding of generated MP3/MP4 files without model weights or
network access. The upstream contracts are
[PyAV](https://github.com/PyAV-Org/PyAV),
[Tauri IPC channels](https://v2.tauri.app/develop/calling-frontend/#channels) and
[PyInstaller onedir bundles](https://pyinstaller.org/en/stable/operating-mode.html).

## Dependency maintenance

Commit npm/Cargo lockfiles and the hash-verified universal Python lock. Regenerate
the latter deliberately with `uv pip compile engine/pyproject.toml --extra packaging
--universal --python-version 3.12 --generate-hashes --output-file engine/requirements.lock`
from `transcriber/`; uv is a maintainer tool, not an installation prerequisite.
Linux installs the hash-pinned CPU build of PyTorch from the PyTorch wheel
index. Apple silicon uses the standard PyPI wheel. The package check imports the
Cohere runtime on supported platforms without loading weights. When upgrading
Transformers, check the feature extractor's quiet-point splitter with the
chunk progress test and a separate real long-audio run.
The application minimum is macOS 14 because of the pinned ARM64 media wheels.
The direct PyAV decoder passes
`metadata_errors` to `av.open`. The real MP3/MP4 decoding test must pass before
lifting this compatibility constraint, even when dependency resolution succeeds.
See the [PyAV 19 API removals](https://github.com/PyAV-Org/PyAV/blob/v19.0.2/CHANGELOG.rst).

Review `npm audit`, `npm outdated` and `npm ls --all` after dependency updates.
The scoped minimatch overrides follow Straggler's toolchain workaround; reassess
them when updating their parents. `allowScripts` approves the pinned esbuild
install script. Do not apply automatic major downgrades or suppress audit results.

Compare the full audit with `npm audit --omit=dev` and review findings for
both the development tools and the shipped application. Keep audit evidence
with the candidate since published advisories change independently of the lock.

## Packaging commands

See the [packaging guide](../docs/guide.md#packaging-and-releases). A plain Tauri
build does not prepare the internal engine; `npm run bundle` does. Prepared workers,
licenses, provenance and native candidates stay under `packaging/generated`.
Source setup and packaging download code dependencies, never model weights.

Build release candidates from a fresh checkout. The install hook preserves
existing Python environments, which can retain packages from earlier releases.
Check the recorded dependency inventory against the current lock.

For a native release build, use `npm run bundle -- --bundles dmg` on macOS
or `npm run bundle -- --bundles deb` on Ubuntu. Start with a clean output
directory. Archive prior DMGs before rebuilding. On macOS, the wrapper builds
the app once, signs the engine and app ad hoc, creates the image and verifies
the mounted copy. A bare Tauri build skips this release procedure.
See [macOS verification](../docs/packaging-and-releases.md#verify-the-macos-download)
for the post-download check and signing limitations.

From this directory run
`../engine/.venv/bin/python packaging/candidate.py stage` after verification.
Staging requires a fresh `packaging/generated/candidate` directory and checks
version consistency. Archive prior candidates separately. The optional workflow
combines artifacts with `candidate.py assemble` and checks their digests.
See the [release checklist](../docs/packaging-and-releases.md#release-checklist).

## Output and website checks

Browser tests cover keyboard selection, preferences, manual and automatic
export, collisions, recovery, preview and the static site at phone and desktop
widths. Native smoke uses a temporary configuration, writes numbered files
through IPC and exercises manual mode without automating the system picker.
The real-engine scenario captures both screens with an empty model cache.
Review the images under `test-results/native/real-engine` before updating
`../docs/screenshots/` and `../site/assets/desktop.png`. Verify clipboard,
file-manager integration and OS dialogs separately on each target.
