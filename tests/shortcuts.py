"""Open the app offline with the opaque origin used by an iOS data URL."""
import base64
import hashlib
import json
import os
from pathlib import Path
from tempfile import TemporaryDirectory

from playwright.sync_api import expect, sync_playwright
from check import APP, fixtures


def check_pinch(page, views, papers, tops, side=0):
    """Keep the text under the same point during a multi-step pinch and back."""
    for selector, top in zip(papers, tops):
        page.locator(selector).evaluate("""(paper, top) => {
            const view = paper.closest('.book,.paperView');
            view.scrollTop += paper.getBoundingClientRect().top -
                view.getBoundingClientRect().top + top;
        }""", top)

    def coordinates():
        return [page.locator(s).evaluate("""paper => {
            const view = paper.closest('.book,.paperView').getBoundingClientRect();
            const r = paper.getBoundingClientRect();
            return [r.width, (view.left + view.width*.38 - r.left)/r.width,
                    (view.top + view.height*.43 - r.top)/r.height];
        }""") for s in papers]

    def frames():
        page.evaluate("()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))")

    frames()
    original = coordinates()
    for spans, scale in [([80, 110, 140], 1.75), ([140, 115, 80], 1)]:
        page.locator(views).nth(side).evaluate("""(view, spans) => {
            const r = view.getBoundingClientRect();
            function send(type, span) {
                const e = new Event(type, {bubbles:true, cancelable:true});
                const touches = [-1,1].map(d=>({
                    clientX:r.left + r.width*.38 + d*span/2,
                    clientY:r.top + r.height*.43
                }));
                Object.assign(e, {touches: span ? touches : [], changedTouches:touches});
                view.dispatchEvent(e);
            }
            send('touchstart', spans[0]);
            for(const span of spans.slice(1)) send('touchmove', span);
            send('touchend', 0);
        }""", spans)
        frames()
        for before, after in zip(original, coordinates()):
            assert abs(after[0]/before[0] - scale) < .02, (before, after)
            assert abs(after[2] - before[2]) < .01, (before, after)
            assert abs(after[1] - before[1]) < .01, (before, after)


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
    page.click("#redact")
    page.click("#redList")
    expect(page.locator("#redStorage")).to_contain_text("nur für diese Sitzung")
    page.fill("#redTerms", "Vergütung")
    page.click("#redApply")
    page.set_input_files("#redFile", files[0])
    expect(page.locator("#redCount")).to_have_text("4 markiert", timeout=60000)
    page.once("dialog", lambda dialog: dialog.accept())
    page.click("#redClose")
    assert not page.is_visible("#method")
    page.click("#options")
    page.select_option("#method", "pdf")
    page.click("#options")
    for k, path in enumerate(files):
        page.locator(".file input").nth(k).set_input_files(path)
        page.wait_for_selector("#content:enabled")
        assert "konnte nicht" not in page.inner_text("#summary"), page.inner_text("#summary")
    assert page.locator("article").count() == 8, page.inner_text("#results")[:300]
    assert page.is_disabled("#autosave")
    for control in ("#profiles", "#projectSave", "#risk", "#parallel", "#report"):
        assert not page.is_visible(control)
    trigger = page.locator(".side button").first
    trigger.evaluate("el => el.scrollIntoView({block:'start'})")
    offset = page.evaluate("window.scrollY")
    assert offset > 0
    trigger.click()
    expect(page.locator("body")).to_have_css("position", "fixed")
    page.wait_for_selector("#panes canvas:not([hidden]) >> nth=1")
    page.locator(".paperView").first.evaluate("v => v.scrollTop=50")
    assert page.locator(".paperView").first.evaluate("v=>v.scrollTop") == 50
    assert abs(page.evaluate("document.body.getBoundingClientRect().top") + offset) < 1
    check_pinch(page, ".paperView", ["#panes section:first-child canvas",
                                     "#panes section:last-child canvas"], [50, 100])
    assert not page.is_visible("#magnify")
    page.click("#toggleTools")
    assert page.is_visible("#magnify")
    page.click("#detailResult")
    page.click("#comparison form button")
    expect(page.locator("#source")).to_be_visible()
    expect(page.locator("body")).to_have_css("position", "fixed")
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

    expect(page.locator("body")).to_have_css("position", "static")
    assert abs(page.evaluate("window.scrollY") - offset) <= 1
    page.click("#resultView")
    assert not page.is_visible("#hitList")
    a, b = [page.locator(book).bounding_box() for book in ("#bookA", "#bookB")]
    assert a["width"] >= 370 and a["height"] >= 330 and b["y"] > a["y"]
    # The first hit remains selected while we manually read later pages.
    check_pinch(page, ".book", ['#bookA [data-page="3"]', '#bookB [data-page="3"]'],
                [85, 85])
    page.click("#toggleList")
    page.uncheck("#resultSync")
    page.click("#toggleList")
    check_pinch(page, ".book", ['#bookA [data-page="3"]', '#bookB [data-page="2"]'],
                [70, 125], side=1)
    assert "1 / 8" in page.inner_text("#hitPosition")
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
    page.click("#saveMenu")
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
