"""Build and validate the files passed to the GitHub release job."""
import hashlib
import os
from pathlib import Path
import re
import subprocess
import sys
import zipfile

ROOT = Path(__file__).resolve().parents[1]


def main():
    version = (ROOT / "VERSION").read_text(encoding="utf-8").strip()
    if not re.fullmatch(r"(?:0|[1-9][0-9]*)(?:\.(?:0|[1-9][0-9]*)){2}", version):
        raise SystemExit("VERSION must contain X.Y.Z")
    ref = os.getenv("GITHUB_REF", "")
    if ref.startswith("refs/tags/") and ref != f"refs/tags/v{version}":
        raise SystemExit(f"Tag mismatch: expected v{version}, got {ref}")
    title = f"PDF Compare Offline {version}"
    log = (ROOT / "CHANGELOG.md").read_text(encoding="utf-8")
    sections = re.split(r"^## ", log, flags=re.MULTILINE)[1:]
    notes = [s.partition("\n")[2].strip() for s in sections
             if s.partition("\n")[0].strip() == title]
    if len(notes) != 1 or not notes[0]:
        raise SystemExit(f"Expected one nonempty CHANGELOG section: ## {title}")
    stem = f"pdf-compare-offline-{version}"
    readme = (ROOT / "README.md").read_text(encoding="utf-8")
    if not readme.startswith(f"# {title}\n") or f"{stem}.zip" not in readme:
        raise SystemExit("Update the version and download name in README.md")
    subprocess.run([sys.executable, str(ROOT / "build.py")], check=True)
    dist = ROOT / "dist"
    package = dist / (stem + ".zip")
    page = dist / (stem + ".html")
    with zipfile.ZipFile(package) as archive:
        if archive.namelist() != [page.name, "PDFStart.py"] or archive.read(page.name) != page.read_bytes():
            raise SystemExit("Expected the exact standalone HTML in the release ZIP")
        if archive.read("PDFStart.py") != (ROOT / "PDFStart.py").read_bytes():
            raise SystemExit("Incorrect Pythonista launcher")
    digest = hashlib.sha256(package.read_bytes()).hexdigest()
    (dist / (package.name + ".sha256")).write_text(
        f"{digest}  {package.name}\n", encoding="ascii")
    (dist / "release-notes.md").write_text(notes[0] + "\n", encoding="utf-8")
    print(f"Checked {package.name}")


if __name__ == "__main__":
    main()
