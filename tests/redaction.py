"""Inspect the actual PDF download, including the decompressed image samples."""
import os
from random import Random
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
    expect(loc("#redSource")).to_have_value("ocr")
    tab.select_option("#redSource", "pdf")
    tab.set_input_files("#redFile", path)
    loc('.redPaper[data-page="1"] canvas').wait_for()
    tab.click('[data-mode="text"]')
    expect(loc("#redCount")).to_have_text("2 markiert")
    def point(x, y):
        r = loc('.redPaper[data-page="1"] canvas').bounding_box()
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
    tab.click('[data-mode="erase"]')
    tab.touchscreen.tap(*point(96, 46))
    expect(loc("#redCount")).to_have_text("5 markiert")
    tab.click("#redUndo")
    # Frame two centres in reverse order, grazing the e-mail at the bottom.
    tab.mouse.move(*point(160, 138))
    tab.mouse.down()
    tab.mouse.move(*point(20, 32))
    expect(loc(".redPaper .removing")).to_have_count(2)
    tab.mouse.up()
    expect(loc("#redCount")).to_have_text("4 markiert")
    tab.keyboard.press("Control+z")
    expect(loc("#redCount")).to_have_text("6 markiert")
    tab.click('[data-mode="text"]')
    tab.click("#redNext")
    expect(loc("#redNum")).to_have_value("2")
    expect(loc('.redPaper[data-page="2"] div')).to_have_count(3)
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
    loc("#redView").evaluate("v=>v.scrollTo(0,0)")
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
    tab.uncheck("#redSearchable")
    tab.click("#redSave")
    with tab.expect_download() as save:
        tab.click("#redDownload")
    assert save.value.suggested_filename == "Geschwaerzt.pdf"
    inspect(save.value.path())
    expect(loc("#redDownload")).to_be_visible()
    tab.mouse.move(*point(25, 30))
    tab.mouse.down()
    tab.mouse.move(*point(75, 58))
    tab.mouse.up()
    expect(loc("#redDownload")).to_be_hidden()
    tab.click('[data-mode="text"]')
    for y in (46, 92):
        tab.mouse.click(*point(96 if y == 46 else 55, y))
        expect(loc("#redAllSave")).to_have_text("Alle Vorkommen schwärzen und in Begriffsliste aufnehmen")
        tab.click("#redAllSave")
    expect(loc("#redCount")).to_have_text("8 markiert")
    tab.reload()
    expect(loc("#msg")).to_contain_text("Bereit")
    tab.click("#redact")
    tab.click("#redList")
    expect(loc("#redTerms")).to_have_value("mail@example.org\nMarta")
    tab.click("#redDismiss")
    tab.select_option("#redSource", "pdf")
    tab.set_input_files("#redFile", path)
    expect(loc("#redCount")).to_have_text("6 markiert")
    assert not errors, errors
    tab.close()


def logos(browser, folder):
    """Image-only logos at varying offsets, sizes and scan quality."""
    path = folder / "logos.pdf"
    with pymupdf.open() as design, pymupdf.open() as doc:
        logo = design.new_page(width=120, height=50)
        logo.draw_circle((23, 24), 19, fill=(0, 0, 0))
        logo.draw_rect((16, 11, 24, 35), fill=(1, 1, 1))
        logo.insert_text((48, 28), "TEST", fontsize=24)
        logo.draw_rect((47, 33, 114, 39), fill=(0, 0, 0))
        clean = logo.get_pixmap(matrix=pymupdf.Matrix(2, 2), colorspace=pymupdf.csGRAY)
        rand = Random(31)
        samples = bytes(int(v*.72) + rand.randrange(10, 70) for v in clean.samples)
        noisy = pymupdf.Pixmap(pymupdf.csGRAY, clean.width, clean.height, samples, False)
        p = doc.new_page(width=400, height=500)
        p.insert_image((28, 54, 148, 104), pixmap=clean)
        p.insert_image((200, 320, 320, 370), pixmap=clean)
        p.insert_text((32, 235), "Kanzlei am Musterplatz", fontsize=23)
        p.insert_text((32, 253), "Musterweg 1, 10115 Berlin", fontsize=12)
        p = doc.new_page(width=450, height=540)
        p.insert_image((101, 43, 233, 98), pixmap=noisy)
        p.insert_text((90, 156), "Kanzlei am Musterplatz", fontsize=23)
        p.insert_text((90, 174), "Musterweg 1, 10115 Berlin", fontsize=12)
        # A different graphic at the very same coordinates.
        p = doc.new_page(width=400, height=500)
        p.draw_circle((51, 78), 19, fill=(0, 0, 0))
        p.draw_rect((76, 57, 141, 65), fill=(0, 0, 0))
        doc.save(path)
    tab = browser.new_page(viewport={"width": 390, "height": 844}, has_touch=True)
    tab.context.set_offline(True)
    tab.set_default_timeout(12000)
    tab.goto(APP.as_uri())
    loc = tab.locator
    expect(loc("#msg")).to_contain_text("Bereit")
    tab.click("#redact")
    tab.select_option("#redSource", "pdf")
    tab.set_input_files("#redFile", path)
    first = loc('.redPaper[data-page="1"]')
    first.locator("canvas").wait_for()
    tab.click('[data-mode="area"]')

    def select_area(x, y, w, h):
        r = first.bounding_box()
        def point(u, v):
            return r["x"]+r["width"]*u/400, r["y"]+r["height"]*v/500
        tab.mouse.move(*point(x, y))
        tab.mouse.down()
        tab.mouse.move(*point(x+w, y+h))
        tab.mouse.up()
        tab.click("#redRepeat")
        expect(loc("#redTolerance")).to_have_value("normal")

    select_area(40, 150, 100, 50)
    tab.click("#redFind")
    expect(loc("#redStatus")).to_contain_text("gleichförmig")
    expect(loc("#redCount")).to_have_text("1 markiert")
    tab.click("#redUndo")
    select_area(25, 50, 126, 58)
    tab.click("#redKeep")
    expect(loc("#redCount")).to_have_text("1 markiert")
    tab.click("#redRepeat")
    tab.click("#redFind")
    expect(loc("#redStatus")).to_contain_text("2 weitere Bereiche", timeout=12000)
    expect(first.locator("div")).to_have_count(2)
    expect(loc('.redPaper[data-page="2"] div')).to_have_count(1)
    expect(loc('.redPaper[data-page="3"] div')).to_have_count(0)
    tab.click("#redExport")
    tab.uncheck("#redSearchable")
    tab.click("#redSave")
    with tab.expect_download() as save:
        tab.click("#redDownload")
    with pymupdf.open(save.value.path()) as result:
        for n, x, y, w, h in [(0,28,54,120,50), (0,200,320,120,50), (1,101,43,132,55)]:
            image = pymupdf.Pixmap(result, result[n].get_images()[0][0])
            assert all(image.pixel(u, v) == (0, 0, 0)
                       for u in range(x*3, (x+w)*3) for v in range(y*3, (y+h)*3))
        image = pymupdf.Pixmap(result, result[2].get_images()[0][0])
        assert image.pixel(300, 240) == (255, 255, 255)
    tab.click("#redUndo")
    expect(loc("#redCount")).to_have_text("1 markiert")
    expect(loc("#redDownload")).to_be_hidden()
    tab.click("#redRepeat")
    tab.select_option("#redTolerance", "strict")
    tab.click("#redFind")
    expect(loc("#redStatus")).to_contain_text("1 weiterer Bereich")
    tab.click("#redUndo")
    tab.click("#redRepeat")
    tab.select_option("#redTolerance", "normal")
    tab.evaluate("() => {document.querySelector('#redFind').click(); document.querySelector('#redStop').click()}")
    expect(loc("#redStatus")).to_contain_text("abgebrochen")
    expect(loc("#redCount")).to_have_text("1 markiert")
    tab.click("#redUndo")
    select_area(28, 211, 250, 47)
    tab.click("#redFind")
    expect(loc("#redStatus")).to_contain_text("1 weiterer Bereich")
    expect(loc('.redPaper[data-page="2"] div')).to_have_count(1)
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
    expect(tab.locator("#redSource")).to_have_value("ocr")
    tab.set_input_files("#redFile", path)
    expect(tab.locator("#redCount")).to_have_text("1 markiert", timeout=60000)
    tab.click('[data-mode="text"]')
    r = tab.locator(".redPaper").bounding_box()
    tab.touchscreen.tap(r["x"]+r["width"]*0.16, r["y"]+r["height"]*0.33)
    expect(tab.locator("#redSelected")).to_have_text("Familie")
    tab.click("#redAllSave")
    expect(tab.locator("#redStatus")).to_contain_text("nur für diese Sitzung")
    expect(tab.locator("#redCount")).to_have_text("2 markiert")
    tab.click("#redUndo")
    expect(tab.locator("#redCount")).to_have_text("1 markiert")
    tab.click("#redList")
    expect(tab.locator("#redTerms")).to_have_value("Muster\nFamilie")
    tab.click("#redDismiss")
    tab.click("#redExport")
    expect(tab.locator("#redSearchable")).to_be_checked()
    tab.click("#redSave")
    with tab.expect_download() as save:
        tab.click("#redDownload")
    with pymupdf.open(save.value.path()) as result:
        extracted = result[0].get_text()
        assert "Muster" not in extracted and "Berlin" in extracted, extracted
        image = pymupdf.Pixmap(result, result[0].get_images()[0][0])
        assert all(image.pixel(x, y) == (0, 0, 0)
                   for x in range(430, 690) for y in range(214, 267))
    tab.close()


def gestures(browser, folder):
    path = folder / "touch.pdf"
    with pymupdf.open() as doc:
        for i in range(10):
            page = doc.new_page(width=400, height=600)
            page.insert_text((32, 80), f"Dokument {i}")
        doc.save(path)
    tab = browser.new_page(viewport={"width": 390, "height": 844},
                           is_mobile=True, has_touch=True)
    tab.set_default_timeout(10000)
    tab.context.set_offline(True)
    tab.goto(APP.as_uri())
    loc = tab.locator
    expect(loc("#msg")).to_contain_text("Bereit")
    tab.click("#redact")
    tab.select_option("#redSource", "pdf")
    tab.set_input_files("#redFile", path)
    first = loc('.redPaper[data-page="1"]')
    first.locator("canvas").wait_for()
    expect(loc(".redPaper")).to_have_count(10)
    expect(loc('[data-mode="move"]')).to_have_attribute("aria-pressed", "true")
    expect(loc("#redReview")).to_be_checked()
    assert loc("#redView").evaluate("el=>el.classList.contains('review')")
    expect(loc("#redFit")).to_have_value("height")
    tab.click('[data-mode="area"]')
    view = loc("#redView")
    frame = view.bounding_box()
    assert abs(first.bounding_box()["height"] - (frame["height"] - 12)) < 2
    tab.select_option("#redFit", "width")
    width = first.bounding_box()["width"]
    assert abs(width - (frame["width"] - 12)) < 2
    client = tab.context.new_cdp_session(tab)

    def send(kind, *points):
        client.send("Input.dispatchTouchEvent", {"type": "touch" + kind,
                    "touchPoints": [{"x": x, "y": frame["y"] + y, "id": index}
                                    for index, x, y in points]})

    # A second contact cancels even an in-progress rectangle.
    send("Start", (1, 100, 370))
    send("Move", (1, 120, 400))
    send("Start", (1, 120, 400), (2, 270, 400))
    send("Move", (1, 120, 160), (2, 270, 160))
    send("End")
    assert abs(view.evaluate("v=>v.scrollTop")-240) < 3
    expect(loc("#redCount")).to_have_text("0 markiert")
    send("Start", (1, 120, 390), (2, 270, 390))
    send("Move", (1, 120, 70), (2, 270, 70))
    send("End")
    expect(loc("#redNum")).to_have_value("2")
    second = loc('.redPaper[data-page="2"]')
    second.locator("canvas").wait_for()
    def anchor():
        r = second.bounding_box()
        return ((195-r["x"])/r["width"], (frame["y"]+220-r["y"])/r["height"])

    before = anchor()
    send("Start", (1, 135, 220), (2, 255, 220))
    send("Move", (1, 75, 220), (2, 315, 220))
    send("End")
    assert abs(second.bounding_box()["width"]/width-2) < .02
    assert all(abs(a-b) < .012 for a, b in zip(before, anchor()))
    expect(loc("#redCount")).to_have_text("0 markiert")
    send("Start", (1, 90, 110))
    send("Move", (1, 205, 155))
    send("End")
    expect(second.locator("div")).to_have_count(1)
    expect(loc("#redCount")).to_have_text("1 markiert")
    rect = second.locator("div").bounding_box()
    assert abs(rect["width"]-115) < 2 and abs(rect["height"]-45) < 2
    tab.select_option("#redFit", "width")
    expect(loc("#redNum")).to_have_value("2")
    assert abs(second.locator("div").bounding_box()["width"]-57.5) < 2
    view.evaluate("v=>v.scrollTop=v.scrollHeight")
    expect(loc("#redNum")).to_have_value("10")
    loc('.redPaper[data-page="10"] canvas').wait_for()
    expect(first.locator("canvas")).to_have_count(0)
    assert view.locator("canvas").count() <= 4
    tab.click("#redUndo")
    expect(loc("#redCount")).to_have_text("0 markiert")
    tab.close()


def name_modes(browser, folder):
    path = folder / "names.pdf"
    with pymupdf.open() as doc:
        page = doc.new_page(width=400, height=440)
        for i, line in enumerate(["Guten Morgen", "Vielen Dank", "Liebe Grundstückseigentümer",
                                  "Frau Müller", "Max Mustermann", "Mustermann"]):
            page.insert_text((32, 60 + i * 60), line, fontsize=18)
        doc.save(path)
    tab = browser.new_page(color_scheme="dark")
    tab.context.set_offline(True)
    loc = tab.locator
    # Migrate the original rule without enabling the aggressive search.
    tab.goto(APP.as_uri())
    tab.evaluate("localStorage.setItem('pdfCompare.redactionTerms.v1.patterns', 'people')")
    tab.reload()
    expect(loc("#msg")).to_contain_text("Bereit")
    tab.click("#redact")
    tab.select_option("#redSource", "pdf")
    tab.set_input_files("#redFile", path)
    expect(loc("#redCount")).to_have_text("1 markiert")
    expect(loc("html")).to_have_class("dark")
    colors = loc("#redTools [data-mode]").evaluate_all(
        "buttons=>buttons.map(b=>getComputedStyle(b).backgroundColor)")
    assert colors[0] != colors[1] == colors[2], colors
    tab.click("#redList")
    expect(loc("#redPeople")).to_be_checked()
    expect(loc("#redNameMode")).to_have_value("context")
    tab.select_option("#redNameMode", "extended")
    tab.click("#redApply")
    expect(loc("#redCount")).to_have_text("3 markiert")
    tab.uncheck("#redReview")
    tab.select_option("#redFit", "width")
    tab.click('[data-mode="text"]')
    tab.once("dialog", lambda d: d.accept())
    tab.click("#redClose")
    tab.click("#redact")
    tab.set_input_files("#redFile", path)
    expect(loc("#redCount")).to_have_text("3 markiert")
    expect(loc("#redFit")).to_have_value("height")
    expect(loc("#redReview")).to_be_checked()
    expect(loc('[data-mode="move"]')).to_have_attribute("aria-pressed", "true")
    tab.reload()
    expect(loc("#msg")).to_contain_text("Bereit")
    tab.click("#redact")
    tab.click("#redList")
    expect(loc("#redNameMode")).to_have_value("extended")
    tab.uncheck("#redPeople")
    expect(loc("#redNameMode")).to_be_hidden()
    tab.click("#redApply")
    tab.select_option("#redSource", "pdf")
    tab.set_input_files("#redFile", path)
    expect(loc("#redCount")).to_have_text("0 markiert")
    tab.close()


def rule_interactions(browser, folder, method):
    """Check all rules together with a date next to German column headings."""
    path = folder / "letter.pdf"
    with pymupdf.open() as doc:
        page = doc.new_page(width=520, height=640)
        for i, line in enumerate(["Sehr geehrter Herr Meier", "01.07.2025 Deutsche Bank",
                                  "01.07.2025 Betrag", "Telefon 030 12345678"]):
            page.insert_text((37, 80 + i * 106), line, fontsize=23)
        doc.save(path)
    tab = browser.new_page()
    tab.context.set_offline(True)
    tab.goto(APP.as_uri())
    loc = tab.locator
    expect(loc("#msg")).to_contain_text("Bereit")
    tab.click("#redact")
    tab.click("#redList")
    tab.click("#redToggleRules")
    expect(loc("#redNameMode")).to_have_value("context")
    date = loc('#redPatterns [value="date"]')
    date.uncheck()
    tab.click("#redApply")
    tab.select_option("#redSource", method)
    tab.set_input_files("#redFile", path)
    loc(".redPaper canvas").wait_for()

    def check_words(dates):
        boxes = loc(".redPaper div").evaluate_all("""els=>els.map(e=>
            ['left','top','width','height'].map(k=>parseFloat(e.style[k])/100))""")
        expected = {"Meier", "Telefon", "030", "12345678"}
        if dates:
            expected.add("01.07.2025")
        with pymupdf.open(path) as original:
            for x0,y0,x1,y1,word,*_ in original[0].get_text("words"):
                hit = any(x <= (x0+x1)/1040 <= x+w and y <= (y0+y1)/1280 <= y+h
                          for x,y,w,h in boxes)
                assert hit == (word in expected), (word, dates, boxes)

    check_words(False)
    for selected in (True, False):
        tab.click("#redList")
        date.set_checked(selected)
        tab.click("#redApply")
        check_words(selected)
    if method == "ocr":
        tab.click("#redExport")
        tab.click("#redSave")
        with tab.expect_download() as save:
            tab.click("#redDownload")
        with pymupdf.open(save.value.path()) as result:
            text = result[0].get_text()
            assert "Sehr geehrter Herr" in text and "Meier" not in text, text
            assert "Deutsche" in text and "Betrag" in text and text.count("01.07.2025") == 2, text
            assert "12345678" not in text
    tab.click("#redList")
    tab.fill("#redTerms", "01.07.2025")
    tab.click("#redApply")
    check_words(True)
    tab.close()


def patterns(browser, folder):
    path = folder / "automatik.pdf"
    rows = ["Sehr geehrte Frau Dr. Erika Müller,", "Musterstraße 42a",
            "10115 Berlin", "erika.mueller+test@example.org", "+49 (30) 12345678",
            "DE89 3704 0044 0532 0130 00", "12.03.1992", "Müller", "Vertraulich"]
    with pymupdf.open() as doc:
        p = doc.new_page(width=430, height=540)
        for i, text in enumerate(rows):
            p.insert_text((30, 45+48*i), text, fontsize=18)
        p.add_redact_annot((22, 400, 180, 445))
        p.insert_text((30, 500), "Auftrag erledigt", fontsize=18)
        p.insert_text((30, 526), "hidden-original", render_mode=3)
        doc.save(path)
    tab = browser.new_page()
    tab.context.set_offline(True)
    tab.goto(APP.as_uri())
    loc = tab.locator
    expect(loc("#msg")).to_contain_text("Bereit")
    tab.click("#redact")
    tab.click("#redList")
    tab.fill("#redTerms", "Privat\n<test>")
    with tab.context.expect_page() as popup:
        tab.click("#redTextTab")
    expect(popup.value.locator("body")).to_contain_text("<test>")
    assert popup.value.evaluate("window.opener === null")
    popup.value.close()
    tab.click("#redToggleRules")
    expect(loc("#redPatterns input:checked")).to_have_count(6)
    tab.click("#redApply")
    tab.reload()
    expect(loc("#msg")).to_contain_text("Bereit")
    tab.click("#redact")
    tab.select_option("#redSource", "pdf")
    tab.set_input_files("#redFile", path)
    loc(".redPaper canvas").wait_for()
    # Titles and greetings stay visible. The PDF 1.7 /Redact is applied.
    marks = loc(".redPaper div").evaluate_all("""els=>els.map(e=>
       ['left','top','width','height'].map(k=>parseFloat(e.style[k])/100))""")
    with pymupdf.open(path) as original:
        for x0,y0,x1,y1,word,*_ in original[0].get_text("words"):
            hit = any(x <= (x0+x1)/860 <= x+w and y <= (y0+y1)/1080 <= y+h
                      for x,y,w,h in marks)
            expected = y0 < 450 and word not in {"Sehr", "geehrte", "Frau", "Dr."}
            assert hit == expected, (word, hit, marks)
    tab.click("#redExport")
    tab.click("#redSave")
    with tab.expect_download() as save:
        tab.click("#redDownload")
    with pymupdf.open(save.value.path()) as result:
        extracted = result[0].get_text()
        assert "Auftrag" in extracted, extracted
        for secret in ("Erika", "Müller", "Berlin", "Vertraulich", "hidden-original", "example"):
            assert secret not in extracted
        assert not list(result[0].annots())
        image = pymupdf.Pixmap(result, result[0].get_images()[0][0])
        assert all(image.pixel(110, 3*(40+48*i)) == (0,0,0) for i in range(1,len(rows)))
        assert any(image.pixel(x, 3*40) != (0,0,0) for x in range(100, 160))
        name = pymupdf.get_text_length("Sehr geehrte Frau Dr. ", fontsize=18)
        assert image.pixel(int(3*(30+name+10)), 3*40) == (0,0,0)
    expect(loc("#redOpen")).to_have_attribute("target", "_blank")
    # Headless browsers can download PDFs instead of displaying them.
    # Check that both actions point to the exact same sanitised PDF.
    assert loc("#redOpen").get_attribute("href") == loc("#redDownload").get_attribute("href")
    assert tab.url == APP.as_uri()
    tab.close()


if __name__ == "__main__":
    with TemporaryDirectory() as folder, sync_playwright() as pw:
        source = Path(folder) / "private.pdf"
        fixture(source)
        browser = pw.chromium.launch(executable_path=os.getenv("CHROMIUM") or None)
        logos(browser, Path(folder))
        name_modes(browser, Path(folder))
        gestures(browser, Path(folder))
        for method in ("pdf", "ocr"):
            rule_interactions(browser, Path(folder), method)
        patterns(browser, Path(folder))
        run(browser, source)
        scan(browser, Path(folder))
        browser.close()
        print("Offline redaction, presets, /Redact, OCR, storage, touch gestures and PDF samples verified.")
