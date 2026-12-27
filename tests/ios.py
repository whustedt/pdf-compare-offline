"""Exercise the packaged Pythonista launcher with real local HTTP and PDFs."""
from concurrent.futures import ThreadPoolExecutor
from http.client import HTTPConnection
import os
from pathlib import Path
from queue import Queue
import sys
from tempfile import TemporaryDirectory
from urllib.parse import urlsplit

from playwright.sync_api import sync_playwright
from check import APP, fixtures

sys.path.insert(0, str(APP.parent))
from PDFStart import application, check_files, serve


def verify(browser, paths):
    urls = Queue()
    page = browser.new_page(viewport={"width": 390, "height": 844})
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    with ThreadPoolExecutor() as pool:
        server = pool.submit(serve, application(APP.parent), paths, urls.put, port=0)
        url = urls.get(timeout=5)
        address = urlsplit(url)
        assert address.hostname == "127.0.0.1"
        for path, host in [("/", address.netloc), (address.path, "example.org")]:
            conn = HTTPConnection(address.netloc, timeout=5)
            conn.request("GET", path, headers={"Host": host})
            assert conn.getresponse().status == 404
            conn.close()
        response = page.goto(url)
        assert response.headers["cache-control"] == "no-store"
        server.result(timeout=5)
    page.set_default_timeout(90000)
    if not paths:
        page.wait_for_selector("#msg:text('Bereit für zwei PDFs')", state="attached")
        assert not page.is_visible("#redactor")
    elif len(paths) == 1:
        page.wait_for_selector("#redactor[open] #redTools")
        assert not page.is_visible("#redStart")
    else:
        page.wait_for_selector("article", state="attached")
        assert page.locator("article").count() == 8
        assert page.locator(".file span").all_text_contents() == [p.name for p in paths]
        assert not page.is_visible("#redactor")
    assert not page.locator("script[data-name]").count()
    assert not errors, errors
    page.close()


if __name__ == "__main__":
    with TemporaryDirectory() as folder, sync_playwright() as pw:
        directory = Path(folder)
        a, b = fixtures(directory)
        b = b.rename(directory / 'Änderung ">&.PDF')
        # Cross a Base64 chunk boundary without changing the PDF contents.
        with b.open("ab") as pdf:
            pdf.write(b" " * 200000)
        invalid = directory / "invalid.pdf"
        invalid.write_text("invalid")
        for paths in [[invalid], [a, b, a], [a, APP]]:
            try:
                check_files(paths)
            except ValueError:
                continue
            raise AssertionError("Unexpected input accepted")
        for engine in os.getenv("BROWSERS", "chromium webkit").split():
            browser = getattr(pw, engine).launch(executable_path=os.getenv(engine.upper()) or None)
            verify(browser, [])
            verify(browser, [a])
            verify(browser, [b, a])
            browser.close()
            print(engine, "shared redaction and comparison verified")
