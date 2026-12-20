"""Verify the bundled runtime assets against the locked npm packages."""
from pathlib import Path
from filecmp import cmp

root = Path(__file__).resolve().parents[1]
npm = root / "node_modules"
vendor = root / "vendor"
sources = {
    "diff.min.js": "diff/dist",
    "worker.min.js": "tesseract.js/dist",
    "tesseract.min.js": "tesseract.js/dist",
    "tesseract-core-simd-lstm.wasm.js": "tesseract.js-core",
    "deu.traineddata.gz": "@tesseract.js-data/deu/4.0.0_best_int",
    "pdf.min.mjs": "pdfjs-dist/build",
    "pdf.worker.min.mjs": "pdfjs-dist/build",
}
for path in vendor.rglob("*"):
    if not path.is_file() or path.name.startswith("LICENSE"):
        continue
    source = (npm / sources[path.name] / path.name if path.parent == vendor
              else npm / "pdfjs-dist" / path.relative_to(vendor))
    if not cmp(path, source, shallow=False):
        raise SystemExit(f"Vendored file differs from {source}")
