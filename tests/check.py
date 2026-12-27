"""Generate synthetic fixtures and compare browser results offline."""
import os
from pathlib import Path
from tempfile import TemporaryDirectory
from time import perf_counter

import pymupdf
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
VERSION = (ROOT / "VERSION").read_text(encoding="utf-8").strip()
APP = ROOT / f"dist/pdf-compare-offline-{VERSION}.html"
# Publish the guide illustrations with the other synthetic review screenshots.
GUIDE = APP.parent / "review" / "bedienung"


def fixtures(directory):
    paths = []
    for version in range(2):
        doc = pymupdf.open()
        for number in range(1, 5):
            page = doc.new_page()
            page.insert_text((60, 110), f"Abschnitt {number} zur Vergütung", fontsize=16)
            for i in range(8):
                day = 15 if version and i in (1, 5) else 12
                page.insert_text((60, 175 + 60*i),
                                 f"({i+1}) Die Zahlung für Teil {number} ist am {day}. August fällig.",
                                 fontsize=13)
        paths.append(directory / f"version-{version}.pdf")
        doc.save(paths[-1])
        doc.close()
    return paths


def run(browser, url, files, parallel, method="ocr"):
    tab = browser.new_page(viewport={"width": 1366, "height": 800})
    tab.set_default_timeout(120_000)
    errors = []
    tab.on("pageerror", lambda exc: errors.append(str(exc)))
    tab.on("request", lambda r: errors.append(r.url[:100])
           if r.url.startswith(("http:", "https:", "ws:", "wss:")) else None)
    tab.context.set_offline(True)
    if parallel and os.getenv("CHECK_PARALLEL") == "1":
        # Exercise the actual two-worker path even on a two-core CI runner.
        tab.add_init_script("""
          Object.defineProperty(navigator, "hardwareConcurrency", {value: 4});
          Object.defineProperty(navigator, "deviceMemory", {value: 4});
        """)
    tab.goto(url)
    tab.wait_for_selector("#msg:text('Bereit für zwei PDFs')", state="attached")
    assert tab.title() == tab.inner_text("h1") == f"PDF Compare Offline {VERSION}"
    tab.click("#options")
    tab.select_option("#method", method)
    tab.locator("#parallel").set_checked(parallel)
    start = perf_counter()
    for i, path in enumerate(files):
        tab.locator("input[type=file]").nth(i).set_input_files(path)
        tab.wait_for_selector("#content:enabled")
    elapsed = perf_counter() - start
    assert not errors, errors
    assert tab.locator("article").count() == 8, tab.inner_text("#results")[:500]
    snapshot = tab.evaluate("window.testResult")
    print(method, "parallel" if parallel else "serial", round(elapsed, 2), "s",
          tab.inner_text("#summary"), flush=True)
    if method == "pdf":
        tab.locator(".side button").first.click()
        tab.wait_for_selector("#panes canvas:not([hidden]) >> nth=1")
        def positions():
            return tab.locator(".paperView").evaluate_all(
                "vs=>vs.map(v=>[v.scrollLeft,v.scrollTop])")

        def move(i, x, y):
            tab.locator(".paperView").nth(i).evaluate(
                "(v,d)=>v.scrollBy(d[0],d[1])", [x, y])
            tab.evaluate("()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>requestAnimationFrame(r))))")

        assert not tab.is_checked("#syncScroll")
        start_pos = positions()
        move(0, 0, 65)
        before = positions()
        assert before[0][1] > start_pos[0][1] and before[1] == start_pos[1]
        tab.click("#toggleTools")
        tab.check("#syncScroll")
        assert positions() == before
        move(0, 0, 80)
        after = positions()
        assert all(abs(after[k][1]-before[k][1]-80) <= 1 for k in range(2))
        move(1, 0, -80)
        assert positions() == before
        tab.click("#across")
        tab.select_option("#magnify", "200")
        before = positions()
        move(1, 40, 85)
        after = positions()
        for k in range(2):
            assert abs(after[k][0]-before[k][0]-40) <= 1
            assert abs(after[k][1]-before[k][1]-85) <= 1
        tab.uncheck("#syncScroll")
        move(1, 0, 25)
        assert positions()[0] == after[0]
        def pages(a, b):
            tab.wait_for_selector("#panes canvas:not([hidden]) >> nth=1")
            labels = tab.locator(".sheetBar span").all_text_contents()
            assert [int(label.split()[1]) for label in labels] == [a, b], labels

        tab.get_by_label("B nächste Seite").click()
        pages(1, 2)
        tab.check("#syncScroll")
        assert tab.get_by_label("B vorherige Seite").is_disabled()
        tab.get_by_label("A nächste Seite").click()
        pages(2, 3)
        tab.click("#stack")
        tab.get_by_label("B nächste Seite").click()
        pages(3, 4)
        assert tab.get_by_label("A nächste Seite").is_disabled()
        tab.get_by_label("B vorherige Seite").click()
        pages(2, 3)
        tab.get_by_label("A vorherige Seite").click()
        pages(1, 2)
        tab.click("#homePage")
        pages(1, 1)
        tab.uncheck("#syncScroll")
        tab.check("#allMarks")
        tab.click("#ignoreDetail")
        assert tab.locator("article:visible").count() == 7
        assert tab.inner_text("#caption") == "Änderung 02"
        tab.click("#nextOpen")
        assert tab.inner_text("#caption") == "Änderung 03"
        # The result view includes rated items even after the open queue is empty.
        for status in ["Relevant", "Akzeptiert", "Unsicher", "Relevant",
                       "Akzeptiert", "Unsicher", "Relevant"]:
            tab.select_option("#rating", status)
            if not tab.is_disabled("#nextOpen"):
                tab.click("#nextOpen")
        tab.fill("#comment", "Betrag nachfragen")
        assert tab.is_disabled("#nextOpen")
        if not tab.is_visible("#detailResult"):
            tab.click("#toggleTools")
        tab.click("#detailResult")
        assert tab.inner_text("#hitCount") == "7 Fundstellen"
        assert "Betrag nachfragen" in tab.inner_text("#hitList")
        assert tab.locator("#hitList button[aria-current]").inner_text().startswith("2 ·")
        assert tab.locator("#bookA .band").count() == 7
        assert tab.locator("#bookB .band").count() == 7
        assert "Relevant (3)" in tab.inner_text("#categories")
        assert "Ignoriert" not in tab.inner_text("#categories")
        tab.wait_for_selector("#bookA canvas")
        tab.wait_for_selector("#bookB canvas")
        tab.screenshot(path=GUIDE / "ergebnis.png")
        tab.click('#categories button[value="Relevant"]')
        assert tab.locator("#hitList button").count() == 3
        assert tab.locator("#bookB .band").count() == 3
        tab.click("#nextHit")
        assert "3 · Relevant" in tab.inner_text("#hitList button[aria-current]")
        tab.keyboard.press("ArrowLeft")
        assert "2 · Relevant" in tab.inner_text("#hitList button[aria-current]")
        tab.locator("#hitList button").last.click()
        tab.wait_for_selector('#bookA [data-page="3"] canvas')
        assert tab.eval_on_selector("#bookA", "v=>v.scrollTop>v.clientHeight")
        tab.eval_on_selector("#bookA", "v=>v.scrollTop=0")
        tab.evaluate("()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))")
        assert tab.eval_on_selector("#bookB", "v=>v.scrollTop===0")
        tab.uncheck("#resultSync")
        tab.eval_on_selector("#bookB", "v=>v.scrollTop=200")
        tab.evaluate("()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))")
        assert tab.eval_on_selector("#bookB", "v=>v.scrollTop===200")
        assert tab.eval_on_selector("#bookA", "v=>v.scrollTop===0")
        tab.click('#categories button[value="Offen"]')
        assert tab.locator(".book .band").count() == 0
        tab.keyboard.press("Escape")
        assert tab.is_visible("#source")
        tab.keyboard.press("Escape")
        tab.click("#filters")
        tab.check("#showIgnored")
        tab.select_option("#statusFilter", "Unsicher")
        tab.click("#resultView")
        assert tab.inner_text("#hitCount") == "2 Fundstellen"
        tab.click('#categories button[value=""]')
        assert tab.locator("#hitList button").count() == 7
        tab.keyboard.press("Escape")
        tab.uncheck("#showIgnored")
        tab.select_option("#statusFilter", "")
        tab.click("#undo")  # The comment is a separate undo step.
        assert "Betrag nachfragen" not in tab.inner_text("#cards")
        for _ in range(7):
            tab.click("#undo")

        tab.click("#saveMenu")
        with tab.expect_download() as download:
            tab.click("#export")
        report = download.value.path().read_text(encoding="utf-8")
        assert report.startswith(f"PDF Compare Offline {VERSION}")
        assert "\n1. Geändert" not in report and "\n2. Geändert" in report
        tab.click("#restore")
        assert tab.locator("article:visible").count() == 8
        tab.locator(".side button").first.click()
        for _ in range(8):
            tab.click("#ignoreDetail")
        assert "ignoriert" in tab.inner_text("#caption")
        assert tab.is_disabled("#nextOpen")
        if not tab.is_visible("#detailResult"):
            tab.click("#toggleTools")
        tab.click("#detailResult")
        assert tab.inner_text("#hitCount") == "0 Fundstellen"
        assert not tab.locator(".book .band").count()
        tab.keyboard.press("Escape")
        tab.click("#ignoreDetail")
        assert tab.inner_text("#caption") == "Änderung 08"
        assert tab.locator("article:visible").count() == 1
        tab.keyboard.press("Escape")
        tab.click("#restore")

        tab.click("#options")
        tab.click("#edit")
        tab.fill("#upper", "30")
        tab.select_option("#which", "1")
        assert tab.is_checked("#auto")
        tab.fill("#lower", "5")
        tab.select_option("#which", "0")
        assert tab.input_value("#upper") == "30"
        tab.click("#apply")
        tab.wait_for_selector("#content:enabled")
        assert "Abschnitt" in tab.inner_text("#results")
        tab.click("#edit")
        tab.check("#auto")
        tab.click("#dismiss")
        tab.click("#edit")
        assert not tab.is_checked("#auto")
        tab.check("#auto")
        tab.select_option("#which", "1")
        assert tab.input_value("#lower") == "5"
        tab.click("#apply")
        tab.wait_for_selector("#content:enabled")
        assert tab.locator("article").count() == 8
    else:
        tab.click("#resultView")
        tab.wait_for_selector("#bookA canvas")
        tab.wait_for_selector("#bookB canvas")
        assert tab.inner_text("#hitCount") == "8 Fundstellen"
        assert tab.locator("#bookB .band").count() >= 8
        tab.keyboard.press("Escape")
    assert not errors, errors
    tab.close()
    return snapshot


def check_reflow(browser, directory):
    """The same physical text may flow onto entirely different pages."""
    tab = browser.new_page()
    tab.set_default_timeout(30_000)
    tab.context.set_offline(True)
    tab.goto(APP.as_uri())
    tab.wait_for_selector("#msg:text('Bereit für zwei PDFs')", state="attached")
    tab.click("#options")
    tab.select_option("#method", "pdf")
    entries = [f"Artikel {i} regelt die Vergütung im Monat August." for i in range(1, 25)]
    for variant in range(3):
        lines = entries.copy()
        if variant == 2:
            lines.insert(8, "Zusatz: Die Zahlung ist sofort fällig.")
        per_page = 12 if variant == 0 else 8
        path = directory / f"reflow-{variant}.pdf"
        with pymupdf.open() as doc:
            for start in range(0, len(lines), per_page):
                page = doc.new_page()
                for row, text in enumerate(lines[start:start + per_page]):
                    page.insert_text((50, 125 + 40 * row), text)
            doc.save(path)
        tab.locator("input[type=file]").nth(min(1, variant)).set_input_files(path)
        tab.wait_for_selector("#content:enabled")
        if variant == 1:
            assert "Keine Unterschiede" in tab.inner_text("#summary")
        if variant == 2:
            assert tab.locator("article").count() == 1
            assert "Eingefügt" in tab.inner_text("article h3")
            assert "sofort fällig" in tab.locator("article mark").last.inner_text()
    tab.close()
    print("Page reflow and inserted paragraph verified.", flush=True)


def check_review(browser, directory):
    tab = browser.new_page(viewport={"width": 1440, "height": 950})
    tab.set_default_timeout(25000)
    tab.context.set_offline(True)
    tab.goto(APP.as_uri())
    tab.wait_for_selector("#msg:text('Bereit für zwei PDFs')", state="attached")
    tab.click("#options")
    tab.select_option("#method", "pdf")

    def load(k, path):
        tab.locator(".file input").nth(k).set_input_files(path)
        tab.wait_for_selector("#content:enabled")

    for k in range(2):
        path = directory / f"review-{k}.pdf"
        with pymupdf.open() as doc:
            page = doc.new_page()
            for row, text in enumerate([
                str(2025 + k), f"Vertragsnummer {105 + k}",
                "1. Betrag", "2. Frist", "3. Regelung",
            ]):
                y = [38, 70, 180, 260, 340][row]
                page.insert_text((50, y), text)
                if row >= 2:
                    page.insert_text((300, y), [
                        ["1.000 €", "30 Tage", "zulässig"],
                        ["10.000 €", "90 Tage", "nicht zulässig"],
                    ][k][row-2], fontname="helv")
            page.insert_text((250, 810), "Seite 1")
            if k:
                page = doc.new_page()
                page.insert_text((50, 180), "Zusätzliche Seite im Vertrag")
            doc.new_page().insert_text((50, 180), "Unveränderte Schlussbestimmungen")
            doc.new_page()
            for n in range(1, len(doc)-1):
                doc[n].insert_text((250, 810), f"Seite {n+1}")
            doc.save(path)
        load(k, path)
    assert "unvollständig" in tab.inner_text("#summary")
    assert "B S. 4" in tab.inner_text("#detail")
    marks = tab.locator("article mark").all_text_contents()
    for word in ["2025", "2026", "105", "106", "30", "90", "nicht", "10"]:
        assert any(word in text for text in marks), (word, marks)
    tab.click("#filters")
    tab.select_option("#kind", "Zahlen")
    assert tab.locator("article:visible").count() > 0
    tab.select_option("#kind", "")
    tab.screenshot(path=GUIDE / "vergleich.png")
    tab.locator(".side button").first.click()
    tab.locator("#panes canvas").first.wait_for()
    tab.locator("#source").focus()
    tab.keyboard.press("i")
    assert "02" in tab.inner_text("#caption")
    tab.keyboard.press("Control+z")
    assert "01" in tab.inner_text("#caption")
    tab.keyboard.press("ArrowRight")
    tab.keyboard.press("ArrowLeft")
    assert "01" in tab.inner_text("#caption")
    tab.keyboard.press("+")
    assert tab.input_value("#magnify") == "125"
    tab.select_option("#rating", "Relevant")
    tab.fill("#comment", "Betrag <prüfen>")
    tab.wait_for_selector("#panes canvas:not([hidden]) >> nth=1")
    tab.screenshot(path=GUIDE / "details.png")
    tab.keyboard.press("Escape")
    with tab.expect_download() as save:
        tab.click("#saveMenu")
        tab.click("#projectSave")
    project = directory / "test.json"
    save.value.save_as(project)
    tab.click("#undo")
    tab.set_input_files("#projectFile", project)
    tab.wait_for_selector("#source[open]")
    assert tab.input_value("#rating") == "Relevant"
    assert tab.input_value("#comment") == "Betrag <prüfen>"
    tab.keyboard.press("Escape")
    with tab.expect_download() as save:
        tab.click("#saveMenu")
        tab.click("#report")
    assert "Betrag &lt;prüfen&gt;" in save.value.path().read_text()
    tab.click("#visual")
    tab.wait_for_selector("#next:enabled")
    tab.click("#next")
    tab.wait_for_selector("#next:enabled")
    assert "A – ↔ B 2" in tab.inner_text("#pairLabel")
    tab.click("#content")
    tab.click("#options")
    tab.select_option("#method", "auto")
    tab.wait_for_selector("#cancel:visible")
    tab.click("#cancel")
    tab.wait_for_selector("#resume:visible")
    tab.click("#resume")
    tab.wait_for_selector("#content:enabled", timeout=90000)
    assert "A S. 1 · PDF-Text" in tab.text_content("#audit")
    assert "A S. 3 · OCR" in tab.text_content("#audit")
    bad = directory / "bad.pdf"
    bad.write_bytes(b"invalid")
    load(1, bad)
    assert "konnte nicht" in tab.inner_text("#summary")
    with pymupdf.open() as doc:
        doc.new_page().insert_text((50, 150), "Passwortgeschützte Seite")
        doc.save(directory / "secret.pdf", encryption=pymupdf.PDF_ENCRYPT_AES_256,
                 owner_pw="owner", user_pw="secret")
    tab.once("dialog", lambda dialog: dialog.accept("secret"))
    tab.select_option("#method", "pdf")
    load(1, directory / "secret.pdf")
    assert "Passwortgeschützte" in tab.inner_text("#cards")
    tab.close()
    print("Review, projects, page alignment, hybrid OCR and file errors verified.", flush=True)


def main():
    with TemporaryDirectory() as folder, sync_playwright() as pw:
        directory = Path(folder)
        files = fixtures(directory)
        # Expose results only in a temporary test copy, never in the release.
        html = APP.read_text(encoding="utf-8")
        marker = "changes = await compareText(streams);"
        assert html.count(marker) == 1
        test = directory / "check.html"
        test.write_text(html.replace(marker, marker + """
          window.testResult = {source, changes:JSON.parse(JSON.stringify(changes)),
            parallel:document.getElementById('detail').textContent.includes('parallele')};
        """), encoding="utf-8")
        browser = pw.chromium.launch(executable_path=os.getenv("CHROMIUM") or None)
        check_review(browser, directory)
        check_reflow(browser, directory)
        run(browser, APP.as_uri(), files, False, "pdf")
        serial = run(browser, test.as_uri(), files, False)
        parallel = run(browser, test.as_uri(), files, True)
        used = parallel.pop("parallel")
        if os.getenv("CHECK_PARALLEL") == "1":
            assert used, "The parallel OCR branch did not complete"
        assert not serial.pop("parallel")
        assert serial == parallel, "OCR output or change ranges differ"
        print("Equal text, coordinates and changes.",
              "Parallel run verified." if used else "Resource fallback used.")
        browser.close()


if __name__ == "__main__":
    main()
