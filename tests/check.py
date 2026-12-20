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
        tab.keyboard.press("Escape")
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
        tab.click("#ignoreDetail")
        assert tab.inner_text("#caption") == "Änderung 08"
        assert tab.locator("article:visible").count() == 1
        tab.keyboard.press("Escape")
        tab.click("#restore")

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


def main():
    with TemporaryDirectory() as folder, sync_playwright() as pw:
        directory = Path(folder)
        files = fixtures(directory)
        # Expose results only in a temporary test copy, never in the release.
        html = APP.read_text(encoding="utf-8")
        marker = "changes = align(...streams);"
        assert html.count(marker) == 1
        test = directory / "check.html"
        test.write_text(html.replace(marker, marker + """
          window.testResult = {source, changes:JSON.parse(JSON.stringify(changes)),
            parallel:document.getElementById('detail').textContent.includes('parallele')};
        """), encoding="utf-8")
        browser = pw.chromium.launch(executable_path=os.getenv("CHROMIUM") or None)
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
