"""Prepare the files for a manual GitHub Actions release."""
import re
import subprocess
import sys
from pathlib import Path


def version_number(value):
    if not re.fullmatch(r"(?:0|[1-9][0-9]*)(?:\.(?:0|[1-9][0-9]*)){2}", value):
        raise SystemExit("Expected X.Y.Z without a v prefix")
    return tuple(map(int, value.split(".")))


def prepare(version):
    current = Path("VERSION").read_text().strip()
    if version_number(version) <= version_number(current):
        raise SystemExit("Version must increase")

    readme = Path("README.md").read_text()
    for prefix in ("PDF Compare Offline ", "pdf-compare-offline-"):
        readme = readme.replace(prefix + current, prefix + version)

    log = Path("CHANGELOG.md").read_text()
    header, separator, history = log.partition("## PDF Compare Offline ")
    if not separator:
        raise SystemExit("Missing changelog history")
    title, _, notes = header.partition("## Unveröffentlicht")
    if not notes.strip():
        notes = subprocess.check_output(
            ["git", "log", "--no-merges", "--format=- %s", f"v{current}..HEAD"],
            text=True,
        )
    if not notes.strip():
        raise SystemExit("No changes to release")

    Path("CHANGELOG.md").write_text(
        f"{title.rstrip()}\n\n{separator}{version}\n\n{notes.strip()}\n\n{separator}{history}"
    )
    Path("README.md").write_text(readme)
    Path("VERSION").write_text(version + "\n")


if __name__ == "__main__":
    prepare(sys.argv[1])
