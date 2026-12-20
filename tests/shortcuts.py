"""Open the app offline with the opaque origin used by an iOS data URL."""
import base64
import hashlib
import json
import os
from pathlib import Path
from tempfile import TemporaryDirectory

from playwright.sync_api import sync_playwright
from check import APP, fixtures


def verify(browser, files, html):
    page = browser.new_page(viewport={"width": 390, "height": 844})
    page.context.set_offline(True)
    page.set_default_timeout(60000)
    # Chromium limits the size of navigation URLs. Keep the data: origin and
    # supply the unmodified HTML separately, without serving it over HTTP.
    direct = browser.browser_type.name == "webkit"
    data = html.encode() if direct else b"<!doctype html>"
    url = "data:text/html;charset=utf-8;base64," + base64.b64encode(data).decode()
    try:
        page.goto(url)
    except Exception:
        raise AssertionError("Browser could not navigate to the data URL") from None
    if not direct:
        page.set_content(html)
    page.wait_for_selector("#msg:text('Bereit für zwei PDFs')", state="attached")
    assert page.evaluate("location.protocol") == "data:"
    assert page.is_disabled("#autosave")
    available = page.evaluate("!!globalThis.crypto?.subtle")
    print("Web Crypto available:", available, flush=True)
    if not direct:
        assert not available
    page.select_option("#method", "pdf")
    for k, path in enumerate(files):
        page.locator(".file input").nth(k).set_input_files(path)
        page.wait_for_selector("#content:enabled")
        assert "konnte nicht" not in page.inner_text("#summary"), page.inner_text("#summary")
    assert page.locator("article").count() == 8, page.inner_text("#results")[:300]
    assert page.is_disabled("#autosave")
    page.locator(".side button").first.click()
    assert not page.is_visible("#magnify")
    page.click("#toggleTools")
    assert page.is_visible("#magnify")
    page.click("#toggleTools")
    comment = "Betrag prüfen"
    page.evaluate("window.firstOption = document.querySelector('#overview option')")
    page.fill("#comment", comment)
    page.click("#nextOpen")
    assert page.input_value("#comment") == ""
    assert page.evaluate("window.firstOption === document.querySelector('#overview option')")
    assert comment in page.locator("article .meta").first.inner_text()
    page.click("#prevOpen")
    assert page.input_value("#comment") == comment
    page.click("#source form button")

    page.click("#resultView")
    assert not page.is_visible("#hitList")
    a, b = [page.locator(book).bounding_box() for book in ("#bookA", "#bookB")]
    assert a["width"] >= 370 and a["height"] >= 330 and b["y"] > a["y"]
    page.click("#nextHit")
    assert "2 / 8" in page.inner_text("#hitPosition")
    page.click("#toggleList")
    assert comment in page.inner_text("#hitList")
    page.click('#categories button[value="Offen"]')
    page.locator("#hitList button").nth(2).click()
    assert not page.is_visible("#hitList")
    assert "3 / 8" in page.inner_text("#hitPosition")
    page.set_viewport_size({"width": 844, "height": 390})
    a, b = [page.locator(book).bounding_box() for book in ("#bookA", "#bookB")]
    assert a["width"] >= 400 and a["height"] >= 290 and b["x"] > a["x"]
    page.click("#comparison form button")
    with page.expect_download() as save:
        page.click("#projectSave")
    project = json.loads(save.value.path().read_text())
    assert [value for _, value in project["notes"]] == [comment]
    assert project["fileIds"] == [hashlib.sha256(p.read_bytes()).hexdigest() for p in files]
    page.close()


if __name__ == "__main__":
    with TemporaryDirectory() as folder, sync_playwright() as pw:
        files = fixtures(Path(folder))
        html = APP.read_text(encoding="utf-8")
        for engine in os.getenv("BROWSERS", "chromium webkit").split():
            print(engine, flush=True)
            browser = getattr(pw, engine).launch(executable_path=os.getenv(engine.upper()) or None)
            verify(browser, files, html)
            browser.close()
            print("PDF comparison and SHA-256 project identifiers verified.", flush=True)
