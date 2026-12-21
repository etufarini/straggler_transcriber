"""
test_ci_scope.py
Exercise the CI selector against isolated Git history without user configuration.
"""
import os
from pathlib import Path
import subprocess
import sys
import tempfile


selector = Path(__file__).with_name("ci_scope.py")
env = {key: value for key, value in os.environ.items() if not key.startswith("GIT_")}
env.update(GIT_CONFIG_GLOBAL=os.devnull, GIT_CONFIG_NOSYSTEM="1")


# Run the production selector and Git against the temporary checkout only.
def run(*args):
    return subprocess.check_output(args, cwd=root, env=env, text=True, timeout=15).strip()


# Record the fixture and return the exact comparison revision.
def commit():
    run("git", "add", "--all")
    run("git", "commit", "-qm", "Fixture")
    return run("git", "rev-parse", "HEAD")


# Pass event values as arguments just as the workflow does.
def scope(base):
    return run(sys.executable, "-I", str(selector), "--base", base)


with tempfile.TemporaryDirectory() as directory:
    root = Path(directory)
    run("git", "init", "-q")
    run("git", "config", "user.name", "CI fixture")
    run("git", "config", "user.email", "ci@example.invalid")
    ignore = root / ".gitignore"
    ignore.write_text("target/\n")
    base = commit()
    assert scope("") == scope("0" * 40) == scope(base) == "full"
    rule = "/.local-delegation.json\n"
    ignore.write_text("# Local delegation preferences\n" + rule + "\ntarget/\n")
    (root / "AGENTS.md").write_text("Instructions")
    docs = commit()
    assert scope(base) == "common"
    ignore.write_text("target/\n")
    commit()
    assert scope(docs) == "common"
    ignore.write_text(rule + "dist/\n")
    changed = commit()
    assert scope(base) == "full"
    guide = root / "transcriber/docs/guide.md"
    guide.parent.mkdir(parents=True)
    guide.write_text("Guide")
    commit()
    assert scope(changed) == "common"
    (root / "transcriber/desktop").mkdir()
    (root / "transcriber/desktop/app.ts").write_text("application")
    commit()
    assert scope(changed) == "full"
    (root / "transcriber/desktop/app.ts").unlink()
    guide.rename(root / "unexpected\nREADME.md")
    commit()
    assert scope(changed) == "full"
    assert scope(base) == "full"
    print("PASS: known documentation edits, mixed paths and unavailable CI bases")
