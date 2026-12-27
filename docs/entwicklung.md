# Build, Tests und GitHub Actions

[Technische Dokumentation](technik.md) · [Lokale Tests](#lokale-tests) · [PR-Artefakte](#artefakte-im-pull-request) · [Releases](#veröffentlichung) · [Dokumentation aktualisieren](#bebilderte-einführung-aktualisieren)

## Von den Quellen zur Offline-Datei

Der Build benötigt Python ab 3.10 und dessen Standardbibliothek. Im
Stammverzeichnis des Repositorys genügt ein Befehl.

```sh
python3 build.py
```

[build.py](../build.py) arbeitet ausschließlich mit lokalen Dateien.
Die Versionsnummer stammt aus [VERSION](../VERSION). Für eine Version
`X.Y.Z` erzeugt das Skript `dist/pdf-compare-offline-X.Y.Z.html` und
`dist/pdf-compare-offline-X.Y.Z.zip`. Das mit Deflate komprimierte ZIP
enthält genau diese HTML-Datei auf oberster Ebene.

| Schritt in `build()` | Eingabe und Ergebnis |
| --- | --- |
| Anwendung zusammensetzen | Die Liste `modules` bestimmt die Reihenfolge der Dateien aus [src/](../src/). Sie ergeben den [gemeinsamen Modulcode](technik.md#laufzeitarchitektur). |
| Ressourcen einbetten | Aus Unterordnern von [vendor/](../vendor/) entsteht für `ASSETS` ein JSON-Objekt mit Base64-Daten für CMaps, Schriften sowie JS- und WASM-Ressourcen. Schlüssel ist der Dateiname ohne Verzeichnis. Neue Ressourcen brauchen daher eindeutige Namen. |
| Worker und Bibliotheken einsetzen | `LIBMAIN` und `LIBWORK` stehen für PDF.js und seinen Worker. `CORE64`, `WORK64` und `DEU64` enthalten Tesseracts Kern, Worker und deutsches Sprachmodell als Base64. js-sha256, jsdiff und Tesseract.js werden direkt als Skripttext eingesetzt. |
| HTML füllen | [src/index.html](../src/index.html) erhält Titel, Skripte, Anwendungscode und die für HTML maskierten [Dritthinweise](../THIRD_PARTY_NOTICES.txt) samt [Projektlizenz](../LICENSE), sofern vorhanden. Für die einzelnen Bibliotheks- und Skriptplatzhalter prüft das Skript, dass sie jeweils genau einmal vorkommen. |

Die Vorlage ist erst nach der Ersetzung lauffähig. Nach Änderungen in
`src/` neu bauen und die erzeugte HTML-Datei öffnen. Das Verzeichnis
`dist/` ist über [.gitignore](../.gitignore) von der Versionsverwaltung
ausgenommen.

### Warum es zusätzlich npm gibt

[package.json](../package.json) und [package-lock.json](../package-lock.json)
beschreiben Werkzeuge und Bezugsquellen der eingebetteten Bibliotheken.
Das Repository führt die zur Laufzeit benötigte Auswahl separat in
`vendor/`. So kann auch ein Rechner ohne npm oder Netzwerk eine HTML-Datei
bauen. [Dependabot](../.github/dependabot.yml) gruppiert die wöchentlichen
Updates für Actions, Python-Tests, npm-Werkzeuge und Offline-Bibliotheken.

[tests/vendor_check.py](../tests/vendor_check.py) gleicht installierte
Versionen mit der Lockdatei ab. Es prüft die ausgewählten Dateien auf
Bytegleichheit, die Prüfsummen in [vendor.sha256](../vendor.sha256) und
Versionsangaben in README und Dritthinweisen. Mit `--sync` schreibt es
Abweichungen in den Arbeitsbaum. Die Dateiauswahl folgt den bereits
vorhandenen Pfaden. Bei geänderten Dateinamen oder Lizenzen ist eine
manuelle Prüfung erforderlich. Die Schritte zum Aktualisieren stehen in
[SECURITY.md](../SECURITY.md#wartung).

## Lokale Tests

Die folgenden Befehle orientieren sich am Workflow und setzen eine
Bash-Umgebung mit Git, `jq`, `sha256sum`, Python 3.12 und z. B. Node.js
22.13 oder 24 voraus. Zum Einrichten der Abhängigkeiten ist Netzwerkzugriff
erforderlich. Die erste Gruppe prüft den eingecheckten Stand ohne
automatische Synchronisierung.

```sh
npm ci --ignore-scripts
npm run lint
sha256sum --quiet -c vendor.sha256
python3 tests/vendor_check.py
node tests/comparison.mjs
node tests/redaction_patterns.mjs
node tests/redaction_pixels.mjs
python3 tests/preview_link.py
python3 tests/release_check.py
python3 tests/package_check.py
```

- `npm run lint` prüft die JavaScript-Dateien gemeinsam mit ESLint und
  einzeln auf die Formatierung durch Prettier.
  [comparison.mjs](../tests/comparison.mjs),
  [redaction_patterns.mjs](../tests/redaction_patterns.mjs) und
  [redaction_pixels.mjs](../tests/redaction_pixels.mjs) testen Randfilter
  und Änderungen, Suchregeln sowie die Pixel für PDF und OCR.
- [preview_link.py](../tests/preview_link.py) führt das Shell-Skript des
  Kommentarjobs mit einer simulierten GitHub-API und echtem `jq` aus.
  [release_check.py](../tests/release_check.py) prüft die Versionsvorbereitung
  in einem temporären Verzeichnis.
- [package_check.py](../tests/package_check.py) prüft Versionsformat,
  ggf. Tag, README-Titel, ZIP-Namen und genau einen nicht leeren
  Changelog-Abschnitt zur Version. Es ruft selbst `build.py` auf, prüft
  Dateiliste und Bytegleichheit des ZIP-Inhalts und schreibt
  `dist/pdf-compare-offline-X.Y.Z.zip.sha256` sowie `dist/release-notes.md`.

Für die Browsertests die soeben gebaute HTML-Datei verwenden.
Playwright benötigt die Systembibliotheken seiner Browser. Auf dem
Ubuntu-Runner installiert die CI sie zusätzlich mit `--with-deps`.

```sh
python3 -m venv .venv
source .venv/bin/activate
python -m pip install -r tests/requirements.txt
python -m playwright install chromium webkit
python tests/shortcuts.py
python tests/redaction.py
CHECK_PARALLEL=1 python tests/check.py
python tests/review.py
```

[tests/requirements.txt](../tests/requirements.txt) legt die Versionen von
Playwright und PyMuPDF fest. Die Tests erzeugen synthetische Dokumente.
Die Variablen `CHROMIUM` und beim Kurzbefehle-Test auch `WEBKIT` erlauben
die Angabe vorhandener kompatibler Browserprogramme.

| Test | Was er überprüft |
| --- | --- |
| [shortcuts.py](../tests/shortcuts.py) | Offline-Start mit `data:`-Ursprung, Dateikennungen, fehlender lokaler Speicher und mobile Gesten. WebKit lädt die vollständige Daten-URL. Chromium lädt wegen der URL-Länge zuerst eine minimale Daten-URL und erhält dann das HTML über `set_content()`. |
| [redaction.py](../tests/redaction.py) | Bearbeitung, wiederkehrende Bildbereiche, OCR, Rotation und Aufbau der heruntergeladenen PDF bis zu dekomprimierten Bildpunkten |
| [check.py](../tests/check.py) | Vergleich, Umbruch, Seitenzuordnung, Prüfstände, Dateifehler und OCR. Eine temporäre Testkopie gibt Text, Koordinaten und Änderungsbereiche zum Abgleich zwischen serieller und paralleler OCR frei. `CHECK_PARALLEL=1` simuliert ausreichende Ressourcen und verlangt die erfolgreiche Ausführung mit zwei Workern. |
| [review.py](../tests/review.py) | Bedienung, Sicherung und Wiederherstellung, Übernahme von Bewertungen, Druckansicht, Offline-Betrieb, Layout und Ressourcenverbrauch |

### Das Vertragsbeispiel nachstellen

Mit der aktivierten Testumgebung und nach dem Build lassen sich die beiden
PDFs von Seite 5 der [bebilderten Einführung](architektur.pdf) unter `dist/`
erzeugen. Die zusätzliche Zeile in B steht vor dem Seitenwechsel.

```sh
python - <<'PY'
import pymupdf

for name, days in [("A", 12), ("B", 15)]:
    with pymupdf.open() as pdf:
        pdf.new_page().insert_text((60, 180), "Vertrag über die Lieferung der bestellten Produkte.")
        page = pdf.new_page()
        page.insert_text((60, 165), "Die Leistung gilt mit der Abnahme als erbracht.")
        if name == "B":
            page.insert_text((60, 198), "Die Abnahme wird schriftlich bestätigt.")
            page = pdf.new_page()
        page.insert_text((60, 255), f"Zahlbar in {days} Tagen.")
        page.insert_text((60, 380), "Der Versand erfolgt frei Haus.")
        pdf.save(f"dist/Vertrag-{name}.pdf")
PY
```

In der gebauten HTML-Datei „PDF-Text“ wählen und `Vertrag-A.pdf` und
`Vertrag-B.pdf` in dieser Reihenfolge laden. Die erste Fundstelle ist der
eingefügte Satz auf Seite 2. Die zweite trägt den Hinweis „Frist“ und
verbindet die 12 auf Seite 2 mit der 15 auf Seite 3. In der Druckvorschau
lassen sich die markierten Originale mit der Zeichnung auf Seite 8 abgleichen.

### Einen Vergleich im Debugger verfolgen

Für einen Durchlauf mit bekannten Änderungen eignet sich `fixtures()` aus
[tests/check.py](../tests/check.py). Die Funktion erzeugt zwei vierseitige
PDFs, in denen sich pro Seite zwei Zahlungstermine vom 12. auf den 15. August
verschieben. Mit aktivierter Testumgebung lassen sich die Dateien lokal
unter `dist/` erzeugen.

```sh
PYTHONPATH=tests python -c "from check import APP, fixtures; print(fixtures(APP.parent))"
```

Die gebaute HTML-Datei öffnen und als Textquelle „PDF-Text“ wählen. In
den Entwicklerwerkzeugen des Browsers im Modulskript nach `async function
analyze()` suchen und Haltepunkte setzen. Dann `version-0.pdf` als A und
`version-1.pdf` als B laden.

| Haltepunkt | Was sich im Gültigkeitsbereich des Moduls prüfen lässt |
| --- | --- |
| `const data = source.map(tokenize)` | `source[0][0]` enthält die Zeilen der ersten Seite. `pagePairs` enthält vier Paare. |
| `changes = await compareText(streams)` | `streams[0]` und `streams[1]` enthalten die Zahlentoken mit ihren Originalpositionen. |
| `classify()` direkt nach dem Worker-Aufruf | `changes.length` ist 8. Die vier Indizes des ersten Bereichs in `changes[0][0]` lassen sich wie im [Tokenbeispiel](vergleich.md#beispiel-mit-tokenindizes) lesen. |

Die Haltepunkte lassen sich nach dem Durchlauf entfernen. Der Vergleich
braucht dafür keine zusätzlichen Exporte von Variablen auf `window`.

## Ablauf auf GitHub

Der Workflow [Release](../.github/workflows/ci-release.yml) startet für
geöffnete, aktualisierte oder erneut geöffnete Pull Requests
(`opened`, `synchronize`, `reopened`), Pushes auf `main`, Tags mit Präfix
`v` und manuelle Aufrufe. Alle Wege beginnen mit dem Job `test` auf
Ubuntu 24.04. Er hat lesenden Zugriff auf das Repository, holt die volle
Historie und behält keine Checkout-Zugangsdaten. Die Folgejobs setzen
seinen Erfolg voraus.

```mermaid
flowchart TD
    PR["Pull Request"] --> Sync["Offline-Dateien prüfen und synchronisieren"]
    Main["Push auf main"] --> Sync
    Manual["Manueller Start auf main"] --> Version["Neue Version vorbereiten"]
    Version --> Verify["Offline-Dateien nur prüfen"]
    Tag["Push eines v-Tags"] --> Verify
    Sync --> Test["Tests, Paketprüfung und Browsertests"]
    Verify --> Test
    Test -->|PR| Preview["HTML und Screenshots als zwei Artefakte"]
    Preview -->|Berechtigter PR| Link["preview-link prüft den aktuellen Stand"]
    Test -->|Andere Auslöser| Package["tested-package"]
    Package -->|main mit Änderungen an Offline-Dateien| Vendor["sync-vendor"]
    Package -->|Version oder Tag| Release["release"]
```

Bei PRs und Pushes auf `main` prüft der Job zuerst die eingecheckten
SHA-256-Werte. Danach synchronisiert er mit `vendor_check.py --sync` und
prüft den resultierenden Stand erneut. Erzeugt die Synchronisierung
Änderungen, schreibt er `dist/vendor.patch`. So durchlaufen aktualisierte
npm-Abhängigkeiten die Tests mit den tatsächlich daraus übernommenen
Dateien. Für manuelle Releases und Tags muss der vorhandene Stand bereits
passen.

## Artefakte im Pull Request

Nach erfolgreichen Tests lädt der Job zwei getrennte Artefakte hoch.
`N` steht für die PR-Nummer, `R` für `github.run_attempt`, den Versuch
innerhalb eines Workflow-Laufs. Die Aufbewahrungszeit beträgt **14 Tage**.

| Artefakt | Inhalt |
| --- | --- |
| `PDF-Compare-PR-N-R` | Die getestete Datei aus `dist/pdf-compare-offline-*.html`. Beim Download verpackt GitHub Actions das Artefakt als ZIP. |
| `Screenshots-PR-N-R` | Der Ordner `dist/review/` mit PNG-Aufnahmen u. a. von Übersicht, Details, Mobilansicht, Dunkelmodus und Druckbericht sowie `metrics.json` |

`metrics.json` enthält `pages_per_file`, `seconds` und `heap_bytes`.
Der Test vergleicht zwei Tabellen-PDFs mit je 80 Seiten. Er verlangt unter
90 Sekunden und unter 512 MiB gemeldeten JavaScript-Heap. Der Wert
`performance.memory.usedJSHeapSize` gibt keinen Gesamtverbrauch des
Browserprozesses an.

**Welchen Stand prüft der Download?** Der Checkout des PR-Events verwendet
standardmäßig den von GitHub erzeugten Merge-Stand mit dem Zielbranch.
Hinzu kommt die beschriebene Synchronisierung. Der Kommentar nennt zur
Zuordnung die kurze **Head-SHA des PR-Branches**. Die Versionsnummer im
HTML-Dateinamen kann über mehrere PRs und Commits gleich bleiben.

Der Job `test` verlinkt den HTML-Download in der Laufzusammenfassung.
Beide Artefakte sind nach Anmeldung über den Workflow-Lauf erreichbar,
auch bei Forks und Dependabot. Der zusätzliche Kommentar folgt eigenen
Regeln.

1. `preview-link` läuft nur bei PRs aus demselben Repository, deren Autor
   nicht `dependabot[bot]` ist. Nur dieser Kommentarjob benötigt
   `pull-requests: write`. Er checkt keinen PR-Code aus und verwendet die
   beiden Artefakt-URLs aus `test`.
2. Der Job fragt den offenen PR über die GitHub-API erneut ab. Weicht die
   aktuelle Head-SHA vom auslösenden Stand ab oder ist der PR geschlossen,
   endet der Job ohne Kommentar. Läufe für dieselbe Kombination aus PR
   und Head-SHA sind über eine gemeinsame Concurrency-Gruppe koordiniert.
3. Der Job sucht über alle Kommentarseiten nach einem Beitrag von
   `github-actions[bot]` mit dem Marker `<!-- pdf-compare-preview:HEAD_SHA -->`
   für die vollständige SHA. Ein erneuter Lauf derselben Revision aktualisiert
   den Beitrag per `PATCH`. Eine neue Revision bekommt per `POST` einen
   eigenen Kommentar mit beiden Links.

## Übergabe auf main

Außerhalb von PRs speichert `test` für **sieben Tage** das Artefakt
`tested-package`. Es enthält das von Python erzeugte Release-ZIP, seine
SHA-256-Datei, die Release-Notizen und gegebenenfalls `vendor.patch` oder
`version.patch`. Ein gewöhnlicher Push auf `main` veröffentlicht kein Release.

Nur wenn die Synchronisierung beim Push auf `main` etwas geändert hat,
übernimmt `sync-vendor` den getesteten Patch. Der Job mit Schreibrecht auf Repository-Inhalte begrenzt die Pfade
auf `vendor/`, `vendor.sha256`, `README.md` und `THIRD_PARTY_NOTICES.txt`,
prüft die Prüfsummen erneut und pusht einen Bot-Commit ohne Force-Push.
Vor einem Release sollte die Synchronisierung abgeschlossen sein.

## Veröffentlichung

- **Manuell über `workflow_dispatch` auf `main`.** [prepare_release.py](../prepare_release.py)
  verlangt eine höhere Version im Format `X.Y.Z` ohne Präfix und führende
  Nullen. Es aktualisiert `VERSION`, README und [Changelog](../CHANGELOG.md).
  Die Notizen stammen aus dem Abschnitt `## Unveröffentlicht` über der
  bisherigen Historie. Fehlt Text, dienen die Commit-Titel seit dem
  bisherigen Versions-Tag ohne Merge-Commits als Ersatz. Die Vorbereitung
  scheitert bei fehlenden Änderungen oder bereits vorhandenem Tag im
  Checkout. Nach den Tests enthält `version.patch` die geprüften Änderungen.
  Der Job `release` wendet sie an und pusht Versionscommit und Tag atomar.
  Bei einer Wiederholung mit inzwischen vorhandenem Remote-Tag prüft er
  dessen Elterncommit und Inhalt gegen den getesteten Stand.
- **Über einen gepushten Tag.** Bei einem neuen Tag `vX.Y.Z` muss die
  Version im getaggten Commit bereits stimmen. `package_check.py` gleicht
  hierzu `GITHUB_REF` mit `VERSION` ab. Der Release-Job überspringt
  Versionscommit und Tag-Erstellung.

In beiden Fällen lädt `release` das Artefakt `tested-package` herunter,
prüft die SHA-256-Summe des ZIP und veröffentlicht das geprüfte ZIP samt
Prüfsummendatei und Release-Notizen mit `gh release create --verify-tag`.
Zwischen Browsertest und Veröffentlichung findet kein weiterer Build statt.

## Bebilderte Einführung aktualisieren

Die Quelle der [Einführung](architektur.pdf) ist [architektur.html](architektur.html).
Jeder Abschnitt unter `main` entspricht einer Druckseite. Texte, SVG-Zeichnungen
und Drucklayout stehen in derselben Datei. Die Links zum Code verweisen auf
den beschriebenen Versions-Tag. Bei einem Versionswechsel auch die Beispiele,
die Seitenangaben in der [Übersicht](technik.md) und die Linkziele prüfen.

In der [Testumgebung](#lokale-tests) mit installiertem Chromium genügt im
Stammverzeichnis des Repositorys dieser Aufruf.

```sh
python docs/render.py
```

[render.py](render.py) setzt die HTML-Datei offline mit Chromium, prüft die
Seitenränder, Seitenzahl und die Links zum Weiterblättern. Es schreibt
`docs/architektur.pdf` und das [Vorschaubild](architektur-vorschau.png).
Anschließend die Seiten auf Textumbrüche und lesbare Beschriftungen prüfen
und beide Ausgaben mit der HTML-Quelle einchecken. Der Anwendungsbuild und
die Downloads im Pull Request bleiben davon unabhängig.
