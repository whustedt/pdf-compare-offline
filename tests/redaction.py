"""Inspect the actual PDF download, including the decompressed image samples."""
import os
from pathlib import Path
from tempfile import TemporaryDirectory

import pymupdf
from playwright.sync_api import sync_playwright, expect
from check import APP


def fixture(path):
    with pymupdf.open() as doc:
        doc.set_metadata({"author": "private-author", "title": "private-title"})
        doc.set_xml_metadata("<x>private-xmp</x>")
        doc.embfile_add("private.txt", b"private-attachment")
        for rotation in (0, 90):
            p = doc.new_page(width=400, height=500)
            p.insert_text((30, 55), "Hallo Marta Ende", fontsize=20)
            p.insert_text((30, 100), "MARTA", fontsize=20)
            p.insert_text((30, 150), "mail@example.org", fontsize=16)
            p.insert_text((30, 190), "private-ocr", render_mode=3)
            p.draw_rect((42, 212, 90, 255), fill=(1, 0, 0))
            pic = pymupdf.Pixmap(pymupdf.csRGB, (0, 0, 20, 20), 0)
            pic.set_rect(pic.irect, (0, 0, 255))
            p.insert_image((120, 212, 160, 252), pixmap=pic)
            p.add_text_annot((240, 240), "private-comment")
            p.add_freetext_annot((40, 300, 240, 335), "private-note")
            field = pymupdf.Widget()
            field.field_type = pymupdf.PDF_WIDGET_TYPE_TEXT
            field.field_name = "private-field"
            field.field_value = "private-value"
            field.rect = pymupdf.Rect(40, 350, 240, 385)
            p.add_widget(field)
            p.set_rotation(rotation)
        doc.save(path)


def inspect(path):
    data = path.read_bytes()
    assert b"private" not in data and b"/Info" not in data and b"/Prev" not in data
    with pymupdf.open(path) as doc:
        assert not doc.is_repaired and len(doc) == 2 and doc.xref_length() == 9
        assert not doc.embfile_count() and not doc.get_xml_metadata()
        for i, p in enumerate(doc):
            assert not p.get_text() and not p.get_drawings() and not p.get_links()
            assert not list(p.annots()) and not list(p.widgets())
            assert not p.get_fonts() and len(p.get_images()) == 1
            assert p.rect == pymupdf.Rect(0, 0, 500 if i else 400, 400 if i else 500)
            image = pymupdf.Pixmap(doc, p.get_images()[0][0])
            assert image.n == 3 and not image.alpha
            def color(x, y):
                return image.pixel(*((1499 - y*3, x*3) if i else (x*3, y*3)))
            black, white = (0, 0, 0), (255, 255, 255)
            for x1, x2, y1, y2 in [(83, 132, 40, 57), (30, 98, 86, 102), (31, 160, 140, 153)]:
                assert all(color(x, y) == black for x in range(x1, x2) for y in range(y1, y2))
            assert color(22, 43) == white
            assert any(color(x, 47) == black for x in range(30, 75))
            # The visible text annotation and form appearance must not be baked in.
            assert all(color(x, y) == white for x in range(42, 200) for y in range(300, 380))
            if i:
                assert color(55, 233) == (255, 0, 0) and color(131, 233) == (0, 0, 255)
            else:
                assert all(color(x, y) == black for x in range(40, 162) for y in range(210, 260))


def run(browser, path):
    tab = browser.new_page(viewport={"width": 1280, "height": 850}, has_touch=True)
    tab.context.set_offline(True)
    tab.set_default_timeout(12000)
    errors = []
    tab.on("pageerror", lambda exc: errors.append(str(exc)))
    tab.on("request", lambda r: errors.append(r.url[:100])
           if r.resource_type != "document" and r.url.startswith(("http:", "https:", "ws:", "wss:")) else None)
    tab.goto(APP.as_uri())
    loc = tab.locator
    expect(loc("#msg")).to_contain_text("Bereit")
    tab.click("#redact")
    tab.click("#redList")
    tab.fill("#redTerms", "Vorname\nMAIL@example.org")
    tab.click("#redApply")
    tab.reload()
    expect(loc("#msg")).to_contain_text("Bereit")
    tab.click("#redact")
    tab.click("#redList")
    expect(loc("#redTerms")).to_have_value("Vorname\nMAIL@example.org")
    tab.fill("#redTerms", "mail@example.org")
    tab.click("#redApply")
    tab.set_input_files("#redFile", path)
    expect(loc("#redCount")).to_have_text("2 markiert")
    def point(x, y):
        r = loc("#redCanvas").bounding_box()
        return r["x"] + r["width"]*x/400, r["y"] + r["height"]*y/500

    tab.mouse.move(*point(50, 46))
    tab.mouse.down()
    tab.mouse.move(*point(96, 46))
    tab.mouse.up()
    expect(loc("#redSelected")).to_have_text("Hallo Marta")
    tab.click("#redCancel")
    tab.mouse.click(*point(96, 46))
    expect(loc("#redSelected")).to_have_text("Marta")
    tab.click("#redOne")
    expect(loc("#redCount")).to_have_text("3 markiert")
    tab.click("#redUndo")
    tab.mouse.click(*point(96, 46))
    tab.click("#redAll")
    expect(loc("#redCount")).to_have_text("6 markiert")
    tab.click("#redNext")
    expect(loc("#redNum")).to_have_value("2")
    expect(loc("#redPaper div")).to_have_count(3)
    tab.click("#redPrev")
    expect(loc("#redNum")).to_have_value("1")
    for width, height in [(820, 1180), (844, 390), (390, 844)]:
        tab.set_viewport_size({"width": width, "height": height})
        assert loc("#redactor").evaluate("(d)=>d.scrollWidth<=d.clientWidth && d.scrollHeight<=d.clientHeight")
        assert loc("#redView").bounding_box()["height"] > 120
    tab.touchscreen.tap(*point(96, 46))
    tab.click("#redCancel")
    tab.click('[data-mode="area"]')
    tab.click("#redPlus")
    tab.mouse.move(*point(170, 265))
    tab.mouse.down()
    tab.mouse.move(*point(33, 205))
    tab.mouse.up()
    expect(loc("#redCount")).to_have_text("7 markiert")
    tab.click("#redList")
    tab.fill("#redTerms", "")
    tab.click("#redApply")
    expect(loc("#redCount")).to_have_text("5 markiert")
    tab.click("#redList")
    tab.fill("#redTerms", "mail@example.org")
    tab.click("#redApply")
    expect(loc("#redCount")).to_have_text("7 markiert")
    tab.check("#redReview")
    tab.click("#redExport")
    with tab.expect_download() as save:
        tab.click("#redSave")
    assert save.value.suggested_filename == "Geschwaerzt.pdf"
    inspect(save.value.path())
    expect(loc("#redDownload")).to_be_visible()
    tab.mouse.move(*point(25, 30))
    tab.mouse.down()
    tab.mouse.move(*point(75, 58))
    tab.mouse.up()
    expect(loc("#redDownload")).to_be_hidden()
    assert not errors, errors
    tab.close()


def scan(browser, folder):
    """Use a real image-only input and an opaque origin like iOS Shortcuts."""
    path = folder / "scan.pdf"
    with pymupdf.open() as original, pymupdf.open() as doc:
        page = original.new_page(width=400, height=240)
        page.insert_text((32, 90), "Familie Muster", fontsize=30)
        page.insert_text((32, 160), "Berlin 2026", fontsize=30)
        raster = page.get_pixmap(matrix=pymupdf.Matrix(3, 3))
        scanned = doc.new_page(width=400, height=240)
        scanned.insert_image(scanned.rect, pixmap=raster)
        assert not scanned.get_text()
        doc.save(path)
    tab = browser.new_page(viewport={"width": 390, "height": 844}, has_touch=True)
    tab.context.set_offline(True)
    tab.set_content(APP.read_text(encoding="utf-8"))
    expect(tab.locator("#msg")).to_contain_text("Bereit")
    tab.click("#redact")
    tab.click("#redList")
    expect(tab.locator("#redStorage")).to_contain_text("nur für diese Sitzung")
    tab.set_input_files("#redTxt", {"name": "terms.txt", "mimeType": "text/plain", "buffer": b"Muster"})
    expect(tab.locator("#redTerms")).to_have_value("Muster")
    tab.click("#redApply")
    tab.select_option("#redSource", "ocr")
    tab.set_input_files("#redFile", path)
    expect(tab.locator("#redCount")).to_have_text("1 markiert", timeout=60000)
    tab.click("#redExport")
    with tab.expect_download() as save:
        tab.click("#redSave")
    with pymupdf.open(save.value.path()) as result:
        image = pymupdf.Pixmap(result, result[0].get_images()[0][0])
        assert all(image.pixel(x, y) == (0, 0, 0)
                   for x in range(430, 690) for y in range(214, 267))
    tab.close()


if __name__ == "__main__":
    with TemporaryDirectory() as folder, sync_playwright() as pw:
        source = Path(folder) / "private.pdf"
        fixture(source)
        browser = pw.chromium.launch(executable_path=os.getenv("CHROMIUM") or None)
        run(browser, source)
        scan(browser, Path(folder))
        browser.close()
        print("Offline redaction, storage, desktop, touch and PDF samples verified.")
