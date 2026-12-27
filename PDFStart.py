"""Start PDF Compare Offline in Safari from Pythonista's Shortcuts action."""
import base64
import html
import secrets
import shutil
import sys
import time
import webbrowser
from http.server import BaseHTTPRequestHandler, HTTPServer
from pathlib import Path


MARKER = b'<!-- PDFStart -->'


def application(folder):
    pages = list(folder.glob('pdf-compare-offline-*.html'))
    if len(pages) == 1:
        with pages[0].open('rb') as page:
            if MARKER in page.read(4096):
                return pages[0]
    raise ValueError('Bitte genau eine passende PDF-Compare-HTML neben PDFStart.py ablegen.')


def check_files(paths):
    if len(paths) > 2:
        raise ValueError('Bitte eine PDF zum Schwärzen oder zwei zum Vergleichen teilen.')
    for path in paths:
        if path.suffix.lower() != '.pdf' or not path.is_file():
            raise ValueError('Bitte nur PDF-Dateien teilen.')
        with path.open('rb') as pdf:
            if b'%PDF-' not in pdf.read(1024):
                raise ValueError('PDF-Kopf fehlt. Bitte die Datei prüfen.')


def write_page(output, page, paths):
    # One response: iOS may suspend Pythonista as soon as Safari takes over.
    with page.open('rb') as source:
        before, marker, after = source.read(4096).partition(MARKER)
        if not marker:
            raise ValueError('Inkompatible HTML-Datei.')
        output.write(before)
        for path in paths:
            name = html.escape(path.name)
            output.write(f'<script type="application/pdf" data-name="{name}">'.encode())
            with path.open('rb') as pdf:
                # A multiple of three avoids padding between Base64 chunks.
                while chunk := pdf.read(3 * 65536):
                    output.write(base64.b64encode(chunk))
            output.write(b'</script>')
        output.write(after)
        shutil.copyfileobj(source, output)


def serve(page, paths, launch, port=8765):
    check_files(paths)
    route = '/' + secrets.token_urlsafe(32)

    class Handler(BaseHTTPRequestHandler):
        # Bound idle connections, including speculative browser connections.
        timeout = 5

        def log_message(self, *args):
            pass  # Keep the one-time URL out of the console.

        def do_GET(self):
            if self.path != route or self.headers.get('Host') != host:
                self.send_error(404)
                return
            self.send_response(200)
            self.send_header('Content-Type', 'text/html; charset=utf-8')
            self.send_header('Cache-Control', 'no-store')
            self.send_header('Referrer-Policy', 'no-referrer')
            self.send_header('X-Frame-Options', 'DENY')
            self.end_headers()
            write_page(self.wfile, page, paths)
            self.server.sent = True

    with HTTPServer(('127.0.0.1', port), Handler) as server:
        host = f'127.0.0.1:{server.server_port}'
        server.sent = False
        launch('http://' + host + route)
        deadline = time.monotonic() + 30
        while not server.sent:
            server.timeout = deadline - time.monotonic()
            if server.timeout <= 0:
                raise TimeoutError('Safari hat die Seite nicht abgerufen. Bitte erneut starten.')
            server.handle_request()


if __name__ == '__main__':
    import console

    try:
        serve(application(Path(__file__).resolve().parent),
              [Path(arg) for arg in sys.argv[1:]], webbrowser.get('safari').open)
    except (ValueError, OSError) as error:
        console.alert('PDF Compare Offline', str(error), 'OK', hide_cancel_button=True)
