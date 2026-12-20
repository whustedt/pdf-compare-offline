"""Check the offline snapshot or synchronize it with npm ci --ignore-scripts."""
import argparse
import hashlib
import json
from pathlib import Path
import re

root = Path(__file__).resolve().parents[1]
npm = root / "node_modules"
vendor = root / "vendor"
sources = {
    "sha256.min.js": "js-sha256/build",
    "diff.min.js": "diff/dist",
    "worker.min.js": "tesseract.js/dist",
    "tesseract.min.js": "tesseract.js/dist",
    "tesseract-core-simd-lstm.wasm.js": "tesseract.js-core",
    "deu.traineddata.gz": "@tesseract.js-data/deu/4.0.0_best_int",
    "pdf.min.mjs": "pdfjs-dist/legacy/build",
    "pdf.worker.min.mjs": "pdfjs-dist/legacy/build",
}
labels = {
    "PDF.js": "pdfjs-dist",
    "Tesseract.js": "tesseract.js",
    "Tesseract.js-core": "tesseract.js-core",
    "js-sha256": "js-sha256",
    "jsdiff": "diff",
    "@tesseract.js-data/deu": "@tesseract.js-data/deu",
}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--sync", action="store_true")
    sync = parser.parse_args().sync
    lock = json.loads((root / "package-lock.json").read_text())["packages"]
    versions = {}
    for package in labels.values():
        versions[package] = lock["node_modules/" + package]["version"]
        installed = json.loads((npm / package / "package.json").read_text())
        if installed["version"] != versions[package]:
            raise SystemExit(f"Run npm ci first ({package})")
    if "node_modules/tesseract.js/node_modules/tesseract.js-core" in lock:
        raise SystemExit("Select a tesseract.js-core version compatible with tesseract.js")

    def update(path, data):
        if not path.exists() or path.read_bytes() != data:
            if not sync:
                raise SystemExit(f"Out of date: {path.relative_to(root)}")
            path.write_bytes(data)
            print("Updated", path.relative_to(root))

    # Only use the selected offline assets. Do not copy optional PDF scripting engines.
    checksums = []
    for path in sorted(vendor.rglob("*")):
        if not path.is_file():
            continue
        if not path.name.startswith("LICENSE"):
            source = (npm / sources[path.name] / path.name if path.parent == vendor
                      else npm / "pdfjs-dist" / path.relative_to(vendor))
            update(path, source.read_bytes())
        digest = hashlib.sha256(path.read_bytes()).hexdigest()
        checksums.append(f"{digest}  {path.relative_to(root).as_posix()}\n")
    update(root / "vendor.sha256", "".join(checksums).encode())

    for filename in ("README.md", "THIRD_PARTY_NOTICES.txt"):
        path = root / filename
        text = path.read_text(encoding="utf-8")
        for label, package in labels.items():
            if filename == "README.md":
                name = label.replace(".js-core", ".js Core")
                prefix = (r"\[" + re.escape(name) + r"\]\([^)]+\)"
                          if not label.startswith("@") else "`" + label + "`")
            elif label.startswith("@"):
                continue
            else:
                prefix = re.escape(label)
            text, count = re.subn(r"(" + prefix + r" )\d+\.\d+\.\d+",
                                  lambda m: m[1] + versions[package], text)
            if count != 1:
                raise SystemExit(f"Check version of {label} in {filename}")
        update(path, text.encode())


if __name__ == "__main__":
    main()
