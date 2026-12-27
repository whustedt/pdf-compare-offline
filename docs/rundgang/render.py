"""Export the illustrated guide and its cover from the self-contained HTML."""
import os
from pathlib import Path

import pymupdf
from playwright.sync_api import sync_playwright


SOURCE = Path(__file__).with_name("architektur.html")


def render():
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv("CHROMIUM") or None)
        page = browser.new_page(viewport={"width": 1280, "height": 720})
        page.context.set_offline(True)
        page.set_content(SOURCE.read_text(encoding="utf-8"))
        page.emulate_media(media="print")
        sections = page.locator("main > section")
        overflow = sections.evaluate_all("""sections => sections.filter(s =>
            s.scrollWidth > s.clientWidth || s.scrollHeight > s.clientHeight
        ).map(s => s.id)""")
        if overflow:
            raise ValueError(f"Inhalt außerhalb der Druckseite: {overflow}")
        count = sections.count()
        pdf = page.pdf(prefer_css_page_size=True, print_background=True, tagged=True, outline=True)
        browser.close()

    with pymupdf.open(stream=pdf, filetype="pdf") as doc:
        if len(doc) != count:
            raise ValueError(f"{count} Abschnitte ergeben {len(doc)} Seiten")
        for i, sheet in enumerate(doc):
            targets = {link.get("page") for link in sheet.get_links()}
            if (i + 1) % count not in targets:
                raise ValueError(f"Weiterführender Link fehlt auf Seite {i + 1}")
        cover = doc[0].get_pixmap().tobytes("png")

    SOURCE.with_suffix(".pdf").write_bytes(pdf)
    SOURCE.with_name("architektur-vorschau.png").write_bytes(cover)


if __name__ == "__main__":
    render()
