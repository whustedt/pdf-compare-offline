# Sicherheit

Bitte melde Sicherheitsprobleme vertraulich über GitHub unter **Security → Report a vulnerability**, sofern verfügbar. Andernfalls bitte den Maintainer um einen privaten Kontaktweg, ohne Details öffentlich zu posten. Nenne Version, Browser und ein synthetisches Beispiel. Originale, Berichte und Projektdateien können vertrauliche Texte enthalten.

Verwende die aktuelle Veröffentlichung und einen aktuellen Browser. Prüfe heruntergeladene Archive mit der veröffentlichten SHA-256-Prüfsumme.

## Wartung

Dependabot gruppiert wöchentliche Updates nach GitHub Actions, Python-Tests, npm-Werkzeugen und Offline-Bibliotheken. Die npm-Lockdatei legt die Versionen und die Integritätswerte der Pakete fest.

Bei Pull Requests und Pushes auf `main` prüft die CI zuerst die vorhandenen Prüfsummen. Anschließend synchronisiert sie die ausgewählten Dateien aus `npm ci --ignore-scripts`, die Versionsangaben und die Prüfsummen. Bei Änderungen übergibt nur der Lauf auf `main` den Patch als `vendor.patch` im Artefakt `tested-package` an den nächsten Job. [PR-Artefakte](docs/entwicklung.md#artefakte-im-pull-request) enthalten die getestete HTML-Datei sowie separat Screenshots und Messwerte. Bei einem Update vor dem Merge Lizenzänderungen, neue Dateinamen und die Kompatibilität der OCR-Komponenten prüfen.

Nur nach einem erfolgreichen Testlauf auf `main` übernimmt ein eigener Job den getesteten Patch ohne Force-Push. Hat sich der Branch inzwischen geändert, übernimmt der Lauf des neueren Commits die Synchronisierung. Vor dem Release den Abschluss abwarten. Releases und Tags prüfen die Dateien ohne automatische Korrektur. Der lokale Offline-Build bleibt ohne npm möglich.

Lokale Aktualisierung mit Node.js 22.13 oder neuer und Python 3.12

```sh
npm ci --ignore-scripts
python tests/vendor_check.py --sync
python tests/vendor_check.py
sha256sum --quiet -c vendor.sha256
python tests/package_check.py
```
