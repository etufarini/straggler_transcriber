# Testing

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

## Output and website checks

Browser tests cover keyboard selection, preferences, manual and automatic
export, collisions, recovery, preview and the static site at phone and desktop
widths. Native smoke uses a temporary configuration, writes numbered files
through IPC and exercises manual mode without automating the system picker.
The real-engine scenario captures both screens in both themes with an empty model cache.
Review the images under `test-results/native/real-engine` before updating
`transcriber/docs/screenshots/` and the matching desktop images in `transcriber/site/assets/`. Verify clipboard,
file-manager integration and OS dialogs separately on each target.

[Back to the guide](../guide.md)
