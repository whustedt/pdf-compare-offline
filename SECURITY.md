# Sicherheit

Bitte melde Sicherheitsprobleme vertraulich über GitHub unter **Security → Report a vulnerability**, sofern verfügbar. Andernfalls bitte den Maintainer um einen privaten Kontaktweg, ohne Details öffentlich zu posten. Nenne Version, Browser und ein synthetisches Beispiel. Originale, Berichte und Projektdateien können vertrauliche Texte enthalten.

Verwende die aktuelle Veröffentlichung und einen aktuellen Browser. Prüfe heruntergeladene Archive mit der veröffentlichten SHA-256-Prüfsumme.

## Wartung

Vor dem Merge eines Bibliotheksupdates Lizenzänderungen, neue Dateinamen
und die Kompatibilität der OCR-Komponenten prüfen. Die
[Auswahl der Offline-Dateien](docs/technik/entwicklung.md#warum-es-zusätzlich-npm-gibt)
und die [Übernahme des getesteten Patches](docs/technik/entwicklung.md#übergabe-auf-main)
sind im Entwicklungskapitel beschrieben.

Wer die Offline-Dateien lokal aktualisieren möchte, führt mit Node.js
ab 22.13 und Python 3.12 die folgenden Schritte aus. `--sync` schreibt
Änderungen in den Arbeitsbaum. Den Diff vor dem Commit prüfen.

```sh
npm ci --ignore-scripts
python tests/vendor_check.py --sync
python tests/vendor_check.py
sha256sum --quiet -c vendor.sha256
python tests/package_check.py
```
