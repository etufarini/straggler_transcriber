"""
ci_scope.py
Select common checks only for a known documentation diff against the checked-out tree.
"""
import argparse
import re
import subprocess


# Read committed data as bytes, including names with newlines or invalid UTF-8.
def git(*args):
    return subprocess.check_output(["git", *args])


# Match the exact local preferences edit without ignoring unrelated rule changes.
def delegation_only(before, after):
    rule = b"/.local-delegation.json\n"
    block = b"# Local delegation preferences\n" + rule + b"\n"
    # Accept only an insertion or deletion. Moving a rule can change precedence.
    shorter, longer = sorted((before, after), key=len)
    for addition in (block, rule):
        prefix, found, suffix = longer.partition(addition)
        if found and (not prefix or prefix.endswith(b"\n")) and prefix + suffix == shorter:
            return True
    return False


# Compare a PR test merge or main push with the base supplied by the event.
def common_only(base):
    if not re.fullmatch(r"[0-9a-f]{40}", base):
        return False
    # A shallow checkout can lack the previous tip after a multi-commit push.
    if subprocess.run(["git", "cat-file", "-e", base + "^{commit}"], stderr=subprocess.DEVNULL).returncode:
        return False
    diff = git("diff", "--no-renames", "--name-status", "-z", base, "HEAD", "--")
    fields = diff.split(b"\0")[:-1]
    if not fields or len(fields) % 2:
        return False
    for status, path in zip(fields[::2], fields[1::2]):
        if status not in (b"A", b"M", b"D"):
            return False
        if path in (b"README.md", b"AGENTS.md", b"transcriber/desktop/README.md"):
            continue
        if path.startswith(b"transcriber/docs/") and path.endswith(b".md"):
            continue
        if path == b".gitignore" and status == b"M" and delegation_only(
            git("show", base + ":.gitignore"), git("show", "HEAD:.gitignore")
        ):
            continue
        return False
    return True


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--base", required=True, help="Event base SHA, empty for manual runs")
    print("common" if common_only(parser.parse_args().base) else "full")
