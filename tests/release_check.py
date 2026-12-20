"""Exercise release preparation in an isolated directory."""
from pathlib import Path
import subprocess
import sys
import tempfile

root = Path(__file__).resolve().parents[1]
with tempfile.TemporaryDirectory() as folder:
    tmp = Path(folder)
    for name in ("README.md", "VERSION", "CHANGELOG.md"):
        (tmp / name).write_bytes((root / name).read_bytes())
    version = (tmp / "VERSION").read_text().strip()
    for invalid in [version, "0.0.0", "1.02.3", "v2.0.0", "2.0.0\nextra"]:
        result = subprocess.run([sys.executable, root / "prepare_release.py", invalid],
                                cwd=tmp, capture_output=True)
        assert result.returncode and (tmp / "VERSION").read_text().strip() == version
    new = f"{int(version.split('.')[0])+1}.0.0"
    (tmp / "CHANGELOG.md").write_text(
        f"# Tests\n\n## Unveröffentlicht\n\nTestnotiz\n\n## PDF Compare Offline {version}\n\nAlt\n")
    subprocess.run([sys.executable, root / "prepare_release.py", new], cwd=tmp, check=True)
    assert (tmp / "VERSION").read_text().strip() == new
    assert f"pdf-compare-offline-{new}.zip" in (tmp / "README.md").read_text()
    assert f"## PDF Compare Offline {new}\n\nTestnotiz" in (tmp / "CHANGELOG.md").read_text()
