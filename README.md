# PDF Compare Offline 2.1.0

Vergleiche den Wortlaut zweier PDFs, auch wenn ganze Absätze auf die nächste
Seite rutschen. Du kannst außerdem eine einzelne PDF schwärzen. Die Anwendung
läuft als **eine HTML-Datei im Browser**. Auch die deutsche Texterkennung
(OCR) funktioniert offline. Deine Dokumente bleiben auf dem Gerät.

[Schnellstart](#schnellstart) · [Dokumentation](docs/README.md) · [Architektur in Bildern (PDF)](docs/rundgang/architektur.pdf)

## Schnellstart

1. Lade unter [Releases](https://github.com/whustedt/pdf-compare-offline/releases)
   bei **PDF Compare Offline 2.1.0 → Assets** die Datei
   `pdf-compare-offline-2.1.0.zip` herunter und entpacke sie.
2. Öffne `pdf-compare-offline-2.1.0.html` in einer aktuellen Version von Chrome,
   zum Beispiel auf dem Mac. JavaScript und WebAssembly müssen aktiviert sein.
3. Ziehe das Original auf **A** und den Entwurf auf **B**. Der Vergleich startet
   automatisch. Für eine einzelne Datei wähle **PDF schwärzen**.
4. Klicke bei einer Änderung auf die Seitenangabe, um beide Originale zu sehen.
   Zum Weiterarbeiten wähle vor dem Schließen **Speichern & laden → Prüfstand speichern**.

Für die fertige Anwendung brauchst du keine Installation. Aus dem Archiv
„Source code“ kannst du die [HTML-Datei selbst bauen](docs/technik/entwicklung.md#anwendung-bauen).

### Start über iOS-Kurzbefehle

Kodiere die entpackte HTML-Datei als Base64 ohne Zeilenumbrüche, stelle
`data:text/html;charset=utf-8;base64,` voran und öffne die URL in Safari.
Wähle die PDFs erst in der Anwendung aus. Sichere deinen Prüfstand als Datei,
da der Browser hier den lokalen Speicher sperren kann. Große PDFs können das
Speicherlimit erreichen. Die automatisierten Tests für Daten-URLs laufen in
Chromium und WebKit unter Linux. Das Verhalten auf einem iPhone kann abweichen.

## Weiterarbeiten

- **[Zwei PDFs vergleichen](docs/bedienung/vergleichen.md)** führt durch Textquellen,
  Fundstellen, Bewertungen, spätere Fassungen und Berichte.
- **[Eine PDF schwärzen](docs/bedienung/schwaerzen.md)** zeigt, wie du Text oder
  Logos markierst und die exportierte Kopie prüfst.
- **[Technik und Entwicklung](docs/README.md#die-technik-verstehen)** erklärt die
  Architektur und führt zu Tests, [PR-Downloads](docs/technik/entwicklung.md#artefakte-im-pull-request)
  und Releases.

**Vor der Weitergabe** solltest du bei einer Schwärzung Bild und durchsuchbaren
Text kontrollieren. Auch Prüfstände, Berichte, lokale Sicherungen und eigene
Begriffslisten können vertraulichen Klartext enthalten.

## Komponenten

- [PDF.js](https://github.com/mozilla/pdf.js) 6.5.438 für PDF-Seiten und Text
- [Tesseract.js](https://github.com/naptha/tesseract.js) 7.0.0 und [Tesseract.js Core](https://github.com/naptha/tesseract.js-core) 7.0.0 für die OCR
- [Deutsche Sprachdaten](https://github.com/naptha/tessdata) aus `@tesseract.js-data/deu` 1.0.0, Variante `4.0.0_best_int`
- [js-sha256](https://github.com/emn178/js-sha256) 0.11.1 für Projektdateien ohne Web Crypto
- [jsdiff](https://github.com/kpdecker/jsdiff) 9.0.0 für den Wortvergleich

Die [Lizenzhinweise](THIRD_PARTY_NOTICES.txt) findest du auch in der Hilfe der Anwendung.

[Änderungen je Version](CHANGELOG.md) · [Sicherheit und Kontakt](SECURITY.md)
