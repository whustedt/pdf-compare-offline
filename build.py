"""Build the offline HTML and the end-user ZIP from local files."""
from pathlib import Path
import base64
import html
import json
import zipfile

ROOT = Path(__file__).resolve().parent
VENDOR = ROOT / "vendor"
DIST = ROOT / "dist"
VERSION = (ROOT / "VERSION").read_text(encoding="utf-8").strip()
TITLE = f"PDF Compare Offline {VERSION}"


def encode(path):
    return base64.b64encode(path.read_bytes()).decode("ascii")


def build():
    DIST.mkdir(exist_ok=True)
    data = {f.name: encode(f) for f in sorted(VENDOR.glob("*/*"))
            if f.suffix in {".bcmap", ".ttf", ".pfb", ".wasm", ".js"}}
    modules = ("app", "compare", "pipeline", "ocr", "viewer", "visual", "projects", "results",
               "review", "workspace", "gestures", "print", "redact_pdf", "redact_view",
               "redact_patterns", "redact_images", "redact", "ios")
    app = "\n".join((ROOT / f"src/{name}.js").read_text(encoding="utf-8") for name in modules)
    app = app.replace("ASSETS", json.dumps(data))
    for key, name in {
        "LIBMAIN": "pdf.min.mjs",
        "LIBWORK": "pdf.worker.min.mjs",
        "CORE64": "tesseract-core-simd-lstm.wasm.js",
        "WORK64": "worker.min.js",
        "DEU64": "deu.traineddata.gz",
    }.items():
        assert app.count(key) == 1, key
        app = app.replace(key, encode(VENDOR / name))
    page = (ROOT / "src/index.html").read_text(encoding="utf-8")
    page = page.replace("APP_DISPLAY_NAME", TITLE)
    app = app.replace("APP_DISPLAY_NAME", TITLE)
    notices = (ROOT / "THIRD_PARTY_NOTICES.txt").read_text(encoding="utf-8")
    project_license = ROOT / "LICENSE"
    if project_license.is_file():
        notices = (f"{TITLE} – Projektlizenz\n" +
                   project_license.read_text(encoding="utf-8") +
                   "\n\nDrittkomponenten\n" + notices)
    for key, content in {
        "NOTICES_TEXT": html.escape(notices),
        "SHA256_CODE": (VENDOR / "sha256.min.js").read_text(encoding="utf-8"),
        "JSDIFF_CODE": (VENDOR / "diff.min.js").read_text(encoding="utf-8"),
        "TESSERACT_CODE": (VENDOR / "tesseract.min.js").read_text(encoding="utf-8"),
        "APP_CODE": app,
    }.items():
        assert page.count(key) == 1, key
        page = page.replace(key, content)
    target = DIST / f"pdf-compare-offline-{VERSION}.html"
    target.write_bytes(page.encode("utf-8"))
    launcher = DIST / "PDFStart.py"
    launcher.write_bytes((ROOT / launcher.name).read_bytes())
    with zipfile.ZipFile(target.with_suffix(".zip"), "w") as archive:
        for file in (target, launcher):
            archive.writestr(zipfile.ZipInfo(file.name), file.read_bytes(),
                             compress_type=zipfile.ZIP_DEFLATED)
    print(target)


if __name__ == "__main__":
    build()
