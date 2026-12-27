"""Check the local inline links, images and heading anchors used in the docs."""
from pathlib import Path
import re
from urllib.parse import unquote, urlsplit


ROOT = Path(__file__).resolve().parents[1]
DOCS = ROOT / "docs"


def read_markdown(path):
    text = path.read_text(encoding="utf-8")
    # Examples, including Mermaid diagrams, need not contain valid links.
    return re.sub(r"^(```|~~~).*?^\1[ \t]*$", "", text, flags=re.MULTILINE | re.DOTALL)


def anchors(text):
    titles = re.findall(r"^#{1,6} +(.+)$", text, re.MULTILINE)
    return {re.sub(r"[^\w -]", "", title.lower()).replace(" ", "-") for title in titles}


def main():
    pages = {p: read_markdown(p) for p in [*ROOT.glob("*.md"), *DOCS.rglob("*.md")]}
    headings = {p: anchors(text) for p, text in pages.items()}
    errors = []
    links = {p: set() for p in pages}
    for path, text in pages.items():
        prose = re.sub(r"`[^`\n]*`", "", text)
        for href in re.findall(r"\]\(([^\s)]+)\)", prose):
            url = urlsplit(href)
            if url.scheme or url.netloc:
                continue
            target = (path.parent / unquote(url.path)).resolve() if url.path else path
            if target / "README.md" in pages:
                target = target / "README.md"
            if not target.is_relative_to(ROOT) or not target.exists():
                errors.append(f"{path.relative_to(ROOT)}: missing target {href}")
            elif target in pages:
                links[path].add(target)
                if url.fragment and unquote(url.fragment) not in headings[target]:
                    errors.append(f"{path.relative_to(ROOT)}: missing heading {href}")

    # A cycle of chapters linking only to each other is still unreachable.
    pending = [ROOT / "README.md"]
    reached = set()
    while pending:
        page = pending.pop()
        if page not in reached:
            reached.add(page)
            pending.extend(links[page])
    for page in sorted(pages.keys() - reached):
        if page.is_relative_to(DOCS):
            errors.append(f"{page.relative_to(ROOT)}: unreachable from README.md")
    if errors:
        raise SystemExit("\n".join(errors))
    print(f"Documentation links checked in {len(pages)} Markdown files.")


if __name__ == "__main__":
    main()
