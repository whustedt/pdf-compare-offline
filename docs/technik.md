# Technische Dokumentation

Im Vertragsentwurf A steht „Zahlbar in 12 Tagen“ auf Seite 2. In B steht
„Zahlbar in 15 Tagen“ auf Seite 3. Wie findet PDF Compare Offline die
geänderte Zahl und zeigt sie an der richtigen Stelle in beiden Originalen?

[![Zwei PDFs, eine neue Zahlungsfrist. Die bebilderte Einführung öffnen.](architektur-vorschau.png)](architektur.pdf)

**[Architektur in Bildern herunterladen (PDF, 15 Seiten)](architektur.pdf)**
oder die [HTML-Fassung](architektur.html) speichern und offline im Browser
öffnen. Die Zeichnungen führen durch das Beispiel. Über die Links am
Seitenfuß gelangt man zum jeweiligen Quellcode auf GitHub für **2.1.0**.
Die [README](../README.md) erklärt die Bedienung.

## Vom Beispiel zum Quellcode

| Seiten | Frage | Vertiefung |
| --- | --- | --- |
| 2 | Was bringt die HTML-Datei mit und was stellt der Browser bereit? | [Laufzeitarchitektur](#laufzeitarchitektur) |
| 3–7 | Wie erkennt die Anwendung den Satz trotz Seitenwechsel und wann braucht sie OCR? | [Textquellen, Vergleich und Seitenbild](vergleich.md) |
| 8–9 | Wie kommt die Zahl in den Bericht und wie lässt sich eine Bewertung in die nächste Fassung übernehmen? | [Ansichten, Prüfstände und Berichte](pruefstaende.md) |
| 10–11 | Wie verschwinden Name und Logo aus dem Bild und der durchsuchbaren Textschicht? | [Schwärzung und PDF-Erzeugung](schwaerzung.md) |
| 12–14 | Wie entsteht die Offline-Datei und welcher Stand landet im PR oder Release? | [Build, Tests und GitHub Actions](entwicklung.md) |
| 15 | Wie wurde aus dem Wortvergleich ein Werkzeug zum Prüfen und Schwärzen? | [Entwicklung seit 1.0](#wie-die-architektur-gewachsen-ist) |

Zum Ausprobieren lassen sich die [beiden Vertragsentwürfe erzeugen](entwicklung.md#das-vertragsbeispiel-nachstellen).
Ein zweites Beispiel zeigt an [drei Haltepunkten](entwicklung.md#einen-vergleich-im-debugger-verfolgen)
die Daten vor und nach dem Wortvergleich.

## Laufzeitarchitektur

Beim **Vergleich** dienen die Originale als Belege für Änderungen. Bewertungen
und Kommentare lassen sich getrennt von den PDFs speichern. Bei der
**Schwärzung** entsteht aus dem sichtbaren Inhalt eines einzelnen Dokuments
eine neue PDF. Diese unterschiedlichen Ausgaben bestimmen, welche Daten die
Anwendung jeweils bis zum Export aufbewahrt.

```mermaid
flowchart TD
    Files["Lokale PDF-Dateien"] --> Open["openLocalPdf · PDF.js"]
    Open --> Pair["Vergleich A und B"]
    Open --> Editor["Schwärzung einer PDF"]
    OCR["Tesseract.js · deutsche OCR"] --> Pair
    OCR --> Editor
    Pair --> Diff["Wortvergleich im Worker"]
    Pair --> Pages["Seitenpaare und Pixelvergleich"]
    Diff --> Review["Fundstellen und Bewertungen"]
    Pages --> PNG["PNG"]
    Review --> Reports["Prüfstand und Berichte"]
    Editor --> Masks["Markierungen je Seite"]
    Masks --> Raster["Bereinigte Seitenbilder"]
    Raster --> Copy["Neue PDF mit optionaler OCR"]
```

[build.py](../build.py) setzt die Dateien aus `src/` in der dort festgelegten
Reihenfolge zu **einem** Skript vom Typ `module` in
[src/index.html](../src/index.html) zusammen. Die Vorlage enthält auch CSS,
Dialoge und Bedienelemente. Die Quelldateien teilen sich einen lexikalischen
Gültigkeitsbereich. So kann `analyze()` aus [app.js](../src/app.js) direkt
`readPages()` aus [pipeline.js](../src/pipeline.js) aufrufen. Das Kürzel
`$(id)` sucht ein Element über seine HTML-ID. Event-Handler werden schon beim
Ausführen des Skripts registriert.

Das hat Folgen für Änderungen am Code. Neue Dateien müssen in der Liste
`modules` stehen. Namen auf oberster Ebene müssen im gesamten Skript eindeutig
sein. Bei direktem Zugriff auf `let`- oder `const`-Werte während der
Initialisierung zählt die Reihenfolge. Zum Beispiel verwendet
[gestures.js](../src/gestures.js) beim Registrieren der Gesten bereits
`panes` aus [viewer.js](../src/viewer.js) und `books` aus
[results.js](../src/results.js).

### Gemeinsame Dienste und getrennte Zustände

| Aufgabe | Implementierung und Lebensdauer |
| --- | --- |
| PDF öffnen | Beim Start importiert `app.js` PDF.js über eine Blob-URL und setzt `workerSrc` auf den eingebetteten PDF-Worker. `openLocalPdf()` übergibt die gelesenen Bytes, liefert einen Ladeauftrag und behandelt Passwortabfragen über `onPassword`. |
| Ressourcen liefern | `DataFactory.fetch()` dekodiert eingebettete Ressourcen anhand des Dateinamens. `useWorkerFetch: false` lässt sie über diese Factory laden. `isEvalSupported: false` deaktiviert die entsprechende PDF.js-Optimierung. |
| Text erkennen | [ocr.js](../src/ocr.js) baut in `startReader()` eine Worker-URL aus Tesseract-Kern und Worker-Code. Der Worker erhält die deutschen Sprachdaten als Bytes mit `cacheMethod: 'none'`. Vergleich, Zweitlesung und Schwärzung können so eigene Instanzen anfordern. |
| Zwei PDFs vergleichen | `app.js` hält Ladeaufträge, Dokumente, Textquellen und Ergebnisse für A und B. Die Ansichten greifen auf dieselben Änderungsgruppen zu. Der kurzlebige Vergleichsworker erhält nur ausgewählte Tokenfelder. |
| Eine PDF schwärzen | `setupRedaction()` in [redact.js](../src/redact.js) kapselt sein eigenes Dokument, Wörter, Markierungen und Verlauf. Beim Schließen gibt `resetEditor()` diese Sitzung frei. Der Vergleich bleibt bestehen. |

### Offline-Betrieb und vertrauliche Daten

Die HTML-Datei enthält auch Worker, WebAssembly, Schriften und Sprachdaten.
Die Content Security Policy in der Vorlage sperrt mit `default-src 'none'`
nicht ausdrücklich erlaubte Quellen. Sie erlaubt unter anderem eingebettete
Skripte, WebAssembly, Blob-Worker und lokale Bilddaten. Eine Freigabe für
HTTP-Verbindungen fehlt. Die Browsertests schalten den Kontext offline und
prüfen unter anderem auf unerwartete Netzwerkanfragen.

PDF-Bytes, gerenderte Seiten und erkannter Text werden im Browser verarbeitet.
Dauerhafte Daten entstehen durch Downloads, die optionale lokale Sicherung,
eigene Vergleichsprofile und die Begriffsliste samt Suchregeln. Insbesondere
können schon die Schlüssel eines Prüfstands geänderten Wortlaut enthalten.
Der Browserspeicher bietet hier keine anwendungsseitige Verschlüsselung.
Bei einem Start über eine `data:`-URL können sowohl `localStorage` als auch
Web Crypto fehlen. Die [Dateikennungen und Sicherungen](pruefstaende.md#dateiformat)
berücksichtigen diesen Fall. Hinweise zum Umgang mit Beispieldateien und zur
Wartung stehen in [SECURITY.md](../SECURITY.md).

## Wie die Architektur gewachsen ist

Die folgenden Schritte verbinden die Versionen aus dem
[Changelog](../CHANGELOG.md) mit ausgewählten Änderungen am Quellcode.
Die vollständigen Änderungen je Veröffentlichung stehen weiterhin dort.

- **1.0 und 1.1 – Eine Datei als Auslieferungsformat.** Schon der
  [erste Anwendungsstand](https://github.com/whustedt/pdf-compare-offline/commit/da13c8f5c97048702cc096167a9a204df0f48b72)
  bündelte PDF.js, OCR und Wortvergleich. Der Anwendungscode lag damals in
  einer einzigen `app.js`. Die [manuelle Release-Vorbereitung](https://github.com/whustedt/pdf-compare-offline/commit/5ee99fd32bf87b40a03be119f98a11178d09334a)
  verknüpfte anschließend Versionspflege und Veröffentlichung in Actions.
- **1.2 – Vom Vergleich zum Prüfprojekt.** Mit [seitenweiser OCR und speicherbaren Projekten](https://github.com/whustedt/pdf-compare-offline/commit/a6830254b2736a2fc1dfbbc7341ec23f0d00b7f9)
  wurden Extraktion, Ablaufsteuerung, Ansichten und Projektlogik in eigene
  Quelldateien aufgeteilt. Die [durchgehende Ergebnisansicht](https://github.com/whustedt/pdf-compare-offline/commit/f0348bf1aede870f51aff3f6715c159073741831)
  machte dieselben Bewertungen an den Originalseiten sichtbar.
- **1.2.1 bis 1.4.1 – Prüfungen fortsetzen und weitergeben.** Der
  [Fallback für iOS-Kurzbefehle](https://github.com/whustedt/pdf-compare-offline/commit/a25082938b040cc58e876508e119853cbd50928a)
  erhielt die Dateikennungen auch ohne Web Crypto. Auf die
  [PR-Downloads](https://github.com/whustedt/pdf-compare-offline/commit/1d3866454ea2d4550d17be8bab2724baf4833062)
  folgten mit der [erweiterten Prüfung](https://github.com/whustedt/pdf-compare-offline/commit/fb46186098f57150d439b7634f1ecb3b21be40cd)
  Versionsübernahme, Druckberichte sowie eigene Tests für Bedienung und Ressourcenverbrauch.
- **2.0 und 2.1 – Eigenständige Schwärzung.** Der [neue PDF-Export](https://github.com/whustedt/pdf-compare-offline/commit/973b1fa11b63b09077f32c650c751be02be8af37)
  führte einen zweiten Verarbeitungspfad mit Tests der exportierten Pixel ein.
  Darauf bauten [OCR aus bereinigten Bildern](https://github.com/whustedt/pdf-compare-offline/commit/8fff67aa06f1df2bbbafdcffd3562651f05780b8)
  und die [Suche nach wiederkehrenden Bereichen](https://github.com/whustedt/pdf-compare-offline/commit/84207f6b711eafe5204fcdb3f9387378f7ccf042)
  auf. Für die Begutachtung solcher Änderungen verlinkt die CI seit 2.0
  [jeden erfolgreich geprüften aktuellen PR-Stand separat](https://github.com/whustedt/pdf-compare-offline/commit/083408ee86a6aee9a4d2454c539d04061167f52e).
