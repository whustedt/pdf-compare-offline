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
    with page.expect_download() as save:
        page.click("#projectSave")
    project = json.loads(save.value.path().read_text())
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
