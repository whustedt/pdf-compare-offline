"""Offline regression, layout and resource checks using only synthetic PDFs."""
import json
import os
from pathlib import Path
from tempfile import TemporaryDirectory
from time import perf_counter

import pymupdf
from playwright.sync_api import expect, sync_playwright
from check import APP, fixtures


OUTPUT = APP.parent / "review"
OUTPUT.mkdir(exist_ok=True)


def open_page(browser):
    page = browser.new_page(viewport={"width": 1350, "height": 900}, has_touch=True)
    page.set_default_timeout(30000)
    page.context.set_offline(True)
    errors = []
    page.on("pageerror", lambda exc: errors.append(str(exc)))
    page.on("request", lambda r: errors.append(r.url[:100])
            if r.url.startswith(("http:", "https:", "ws:", "wss:")) else None)
    page.goto(APP.as_uri())
    page.wait_for_selector("#msg:text('Bereit für zwei PDFs')", state="attached")
    page.click("#options")
    page.select_option("#method", "pdf")
    page.click("#options")
    return page, errors


def load(page, paths):
    for k, path in enumerate(paths):
        page.locator(".file input").nth(k).set_input_files(path)
        page.wait_for_selector("#content:enabled")
        assert "fehlgeschlagen" not in page.inner_text("#summary")


def capture(page, name):
    page.screenshot(path=OUTPUT / (name + ".png"))


def gesture(page, selector, start, end):
    page.locator(selector).evaluate("""(el, [start, end]) => {
        function touch(type, coords) {
            const points = coords.map((x, identifier) =>
                new Touch({identifier, target: el, clientX: x, clientY: 210}));
            el.dispatchEvent(new TouchEvent(type, {bubbles:true, cancelable:true,
                touches: type==='touchend'?[]:points, changedTouches:points}));
        }
        touch('touchstart', start);
        touch('touchmove', end);
        touch('touchend', end);
    }""", [start, end])


def check_theme(browser):
    page = browser.new_page(color_scheme="dark")
    page.context.set_offline(True)
    page.goto(APP.as_uri())
    root = page.locator("html")
    page.wait_for_selector("#msg:text('Bereit für zwei PDFs')", state="attached")
    expect(root).to_have_class("dark")
    page.click("#options")
    expect(page.locator("#theme")).to_have_value("auto")
    page.emulate_media(color_scheme="light")
    expect(root).not_to_have_class("dark")
    page.emulate_media(color_scheme="dark")
    expect(root).to_have_class("dark")
    page.select_option("#theme", "light")
    expect(root).not_to_have_class("dark")
    page.emulate_media(color_scheme="light")
    page.emulate_media(color_scheme="dark")
    expect(root).not_to_have_class("dark")
    page.select_option("#theme", "auto")
    expect(root).to_have_class("dark")
    page.close()


def exercise(browser, folder):
    page, errors = open_page(browser)
    paths = fixtures(folder)
    load(page, paths)
    capture(page, "overview")
    page.click("#options")
    page.click("#presets summary")
    page.once("dialog", lambda d: d.accept("Eigener Test"))
    page.click("#saveProfile")
    page.select_option("#method", "auto")
    page.wait_for_selector("#content:enabled")
    page.click("#applyProfile")
    page.wait_for_selector("#content:enabled")
    assert page.input_value("#method") == "pdf"
    page.click("#deleteProfile")
    page.click("#customize summary")
    page.fill("#categoryName", "Juristisch")
    page.click("#addCategory")
    page.click("#saveMenu")
    page.click("#localBackup summary")
    page.check("#autosave")
    page.click("#saveMenu")
    page.click("#filters")
    page.select_option("#risk", "Datum")
    assert page.locator("article:visible").count() == 8
    page.locator(".side button").first.click()
    page.click("#toggleTools")
    page.click("#bookmark")
    page.fill("#comment", "Betrag <prüfen>")
    page.locator("#comment").blur()
    page.click("#undoDetail")
    assert page.input_value("#comment") == ""
    page.click("#redoDetail")
    assert page.input_value("#comment") == "Betrag <prüfen>"
    page.select_option("#batchRating", "Juristisch")
    page.once("dialog", lambda d: d.accept())
    page.click("#batch")
    assert page.input_value("#rating") == "Juristisch"
    page.select_option("#rating", "Relevant")
    page.wait_for_selector("#panes canvas:not([hidden]) >> nth=1")
    capture(page, "details")
    page.click("#source form button")
    assert "8 von 8" in page.inner_text("#done")
    page.check("#stars")
    assert page.locator("article:visible").count() == 1
    page.uncheck("#stars")
    page.fill("#search", "betrag")
    expect(page.locator("article:visible")).to_have_count(1)
    page.fill("#search", "")
    expect(page.locator("article:visible")).to_have_count(8)
    page.click("#options")
    page.select_option("#theme", "dark")
    page.click("#options")
    capture(page, "dark")
    page.click("#options")
    page.select_option("#theme", "auto")
    page.click("#saveMenu")
    page.check("#onlyRelevant")
    page.click("#printReport")
    page.wait_for_selector("#printNow:enabled")
    assert page.locator("#printBody img").count() == 2
    assert page.locator("#printBody h2").count() == 1
    capture(page, "report")
    with pymupdf.open(stream=page.pdf(prefer_css_page_size=True), filetype="pdf") as doc:
        report = " ".join(p.get_text() for p in doc)
        assert "Betrag <prüfen>" in report and "SHA-256" in report, report[:250]
        assert sum(len(p.get_images()) for p in doc) >= 2
    page.click("#endPrint")
    expect(page.locator("#backupStatus")).to_contain_text("gesichert um")
    with page.expect_download() as save:
        page.click("#projectSave")
    project = folder / "test.json"
    save.value.save_as(project)
    data = json.loads(project.read_text())
    assert len(data["matches"]) == 8 and len(data["stars"]) == 1
    assert page.is_visible("#recover")
    # Undo and immediately recover within one event turn, before autosave runs.
    saved = page.evaluate("JSON.stringify(localStorage)")
    page.once("dialog", lambda d: d.accept())
    page.evaluate("""() => {
        document.querySelector('#undo').click();
        document.querySelector('#recover').click();
    }""")
    page.wait_for_selector("#source[open]")
    assert page.input_value("#rating") == "Relevant"
    assert page.evaluate("JSON.stringify(localStorage)") == saved
    assert not page.is_checked("#autosave")
    page.click("#source form button")
    page.once("dialog", lambda d: d.accept())
    page.click("#saveMenu")
    page.click("#forget")
    assert page.is_disabled("#recover")
    page.click("#saveMenu")
    page.set_viewport_size({"width": 390, "height": 844})
    page.evaluate("window.scrollTo(0,0)")
    capture(page, "mobile-overview")
    page.click("#resultView")
    page.wait_for_selector("#bookA canvas")
    # Compare rendered overlay coordinates with the original PDF text bounds.
    with pymupdf.open(paths[0]) as doc:
        rect = doc[0].search_for("12. August")[1]
        left = rect.x0 / doc[0].rect.width
    actual = page.locator("#bookA .word").first.evaluate(
        "b=>parseFloat(b.style.left)/100")
    assert abs(actual - left) < .035, (actual, left)
    capture(page, "mobile")
    page.click("#toggleList")
    capture(page, "categories")
    page.click("#toggleList")
    page.set_viewport_size({"width": 844, "height": 390})
    page.wait_for_selector("#bookB canvas")
    capture(page, "landscape")
    gesture(page, "#bookA", [310], [110])
    assert "2 / 8" in page.inner_text("#hitPosition")
    gesture(page, "#bookA", [100, 200], [50, 210])
    assert page.locator(".book").evaluate_all(
        "bs=>bs.every(b=>b.scrollWidth > 1.4*b.clientWidth)")
    page.click("#comparison form button")
    page.locator(".side button").first.click()
    page.wait_for_selector("#panes canvas:not([hidden]) >> nth=1")
    gesture(page, "#panes", [100, 200], [50, 220])
    assert page.input_value("#magnify") == "170"
    assert page.locator(".paperView").evaluate_all(
        "vs=>vs.every(v=>v.scrollWidth > 1.6*v.clientWidth)")
    pixels = page.locator("#panes canvas").evaluate_all(
        "cs=>cs.reduce((n,c)=>n+c.width*c.height,0)")
    assert 0 < pixels <= 2 * 1600 * 2400
    page.click("#source form button")
    print("Mobile detail bitmap estimate including originals:", pixels * 8, "bytes", flush=True)

    # Same A, a new B. Changed dates in the last paragraph must stay open.
    revised = folder / "revised.pdf"
    with pymupdf.open(paths[1]) as doc:
        last = doc[-1]
        rect = last.search_for("15. August")[-1]
        last.add_redact_annot(rect)
        last.apply_redactions()
        last.insert_text((rect.x0, rect.y1 - 3), "29. August", fontsize=11)
        doc.save(revised)
    page.locator(".file input").nth(1).set_input_files(revised)
    page.wait_for_selector("#content:enabled")
    # Make the old context of the second date ambiguous with the third.
    data["matches"][1]["context"] = data["matches"][2]["context"]
    project.write_text(json.dumps(data))
    page.click("#saveMenu")
    page.click("#priorVersion summary")
    page.set_input_files("#previous", project)

    page.wait_for_selector("#transfer[open]")
    # Dates with repeated, indistinguishable context need manual selection.
    assert page.locator("#candidates select").count() > 0
    assert page.locator("#candidates select").first.input_value() == "0"
    assert page.locator("#candidates select").nth(1).input_value() == ""
    assert page.locator("#candidates select").nth(2).input_value() == ""
    assert not page.locator('#candidates option[value="7"]').count()
    page.locator("#candidates select").first.select_option("0")
    for choice in page.locator("#candidates select").all()[1:]:
        choice.select_option("")
    page.click("#acceptTransfer")
    page.click("#saveMenu")
    assert "1 von" in page.inner_text("#done")
    assert "Betrag <prüfen>" in page.locator("article .meta").first.inner_text()
    page.click("#undo")
    assert "0 von" in page.inner_text("#done")
    page.click("#redo")
    assert "1 von" in page.inner_text("#done")
    # Exercise compatibility with earlier project files.
    page.click("#undo")
    page.set_viewport_size({"width": 1350, "height": 900})
    page.locator(".side button").first.click()
    page.select_option("#rating", "Relevant")
    page.click("#source form button")
    page.click("#saveMenu")
    with page.expect_download() as save:
        page.click("#projectSave")
    current = json.loads(save.value.path().read_text())
    # Simulate the old format without categories, bookmarks or context.
    for field in ("categories", "stars", "matches"):
        current.pop(field)
    legacy = folder / "legacy.json"
    legacy.write_text(json.dumps(current))
    page.set_input_files("#projectFile", legacy)
    page.wait_for_selector("#source[open]")
    assert page.input_value("#rating") == "Relevant"
    page.click("#source form button")
    assert not errors, errors
    page.close()


def benchmark(browser, folder):
    page, errors = open_page(browser)
    paths = []
    for version in range(2):
        path = folder / f"table-{version}.pdf"
        paths.append(path)
        with pymupdf.open() as doc:
            for n in range(80):
                sheet = doc.new_page()
                sheet.insert_text((40, 100), f"Vertrag Abschnitt {n}")
                for r in range(12):
                    y = 160 + r * 45
                    sheet.draw_rect((35, y - 20, 550, y + 10))
                    sheet.insert_text((45, y), f"Position {r + 1}")
                    sheet.insert_text((230, y), f"{200 + r + (version if r == 1 else 0)} EUR")
                    sheet.insert_text((410, y), f"Ziel {14 + r} Tage")
                if n == 0:
                    sheet.insert_text((45, 742), "Er muss zahlen." if version else "Er kann zahlen.")
                    sheet.insert_text((45, 774), "Es ist nicht erlaubt." if version else "Es ist erlaubt.")
            doc.save(path)
    start = perf_counter()
    load(page, paths)
    elapsed = perf_counter() - start
    metrics = {"pages_per_file": 80, "seconds": round(elapsed, 2),
               "heap_bytes": page.evaluate("performance.memory.usedJSHeapSize")}
    print(metrics, flush=True)
    (OUTPUT / "metrics.json").write_text(json.dumps(metrics))
    assert elapsed < 90 and metrics["heap_bytes"] < 512 * 1024**2
    page.click("#filters")
    page.select_option("#risk", "Betrag")
    assert "80 Fundstellen" in page.locator("#overview option").first.inner_text()
    for name in ("Negation", "Verpflichtung"):
        page.select_option("#risk", name)
        assert page.locator("article:visible").count() == 1
    assert not errors, errors
    page.close()


if __name__ == "__main__":
    with TemporaryDirectory() as tmp, sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv("CHROMIUM") or None)
        check_theme(browser)
        exercise(browser, Path(tmp))
        benchmark(browser, Path(tmp))
        browser.close()
