# Straggler Transcriber desktop

## Development guides

[Architecture](../docs/development/architecture.md) · [Testing](../docs/development/testing.md) · [Worker and fixtures](../docs/development/fixtures.md)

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
`allowScripts` approves the pinned esbuild install script. Do not apply
automatic major downgrades or suppress audit results.

Compare the full audit with `npm audit --omit=dev` and review findings for
both the development tools and the shipped application. Keep audit evidence
with the candidate since published advisories change independently of the lock.

## Packaging commands

See the [packaging guide](../docs/development/packaging.md). A plain Tauri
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
See [macOS verification](../docs/development/releases.md#verify-the-macos-download)
for the post-download check and signing limitations.

From this directory run
`../engine/.venv/bin/python packaging/candidate.py stage` after verification.
Staging requires a fresh `packaging/generated/candidate` directory and checks
version consistency. Archive prior candidates separately. The optional workflow
combines artifacts with `candidate.py assemble` and checks their digests.
See the [release checklist](../docs/development/releases.md#release-checklist).

## Branding assets

Use the native icon in `src-tauri/icons/` and the compact mark in `src/assets/`.
Review the [native screenshot procedure](../docs/development/testing.md#output-and-website-checks) before updating Pages.

<a name="test-suites"></a><a name="ci-scope"></a><a name="output-and-website-checks"></a>
[Tests, CI and screenshots](../docs/development/testing.md) ·
<a name="worker-and-fixture-contracts"></a>[Worker and fixture contracts](../docs/development/fixtures.md)
