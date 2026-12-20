# Sicherheit

Bitte melde Sicherheitsprobleme vertraulich über GitHub unter **Security → Report a vulnerability**, sofern verfügbar. Andernfalls bitte den Maintainer um einen privaten Kontaktweg, ohne Details öffentlich zu posten. Nenne Version, Browser und ein synthetisches Beispiel. Originale, Berichte und Projektdateien können vertrauliche Texte enthalten.

Verwende die aktuelle Veröffentlichung und einen aktuellen Browser. Prüfe heruntergeladene Archive mit der veröffentlichten SHA-256-Prüfsumme.

## Wartung

Dependabot prüft wöchentlich Actions, Testwerkzeuge und npm-Abhängigkeiten. Die npm-Einträge für die Browserbibliotheken dokumentieren die eingebetteten Versionen. Updates dieser Einträge ersetzen keine eingebetteten Dateien. Vor dem Merge die zugehörigen Dateien aus den Paketen in `vendor/` übernehmen, Lizenzen und Versionsangaben prüfen und die Prüfsummen nach Sichtprüfung aktualisieren.

```sh
find vendor -type f | LC_ALL=C sort | xargs sha256sum > vendor.sha256
python tests/package_check.py
```

Die Prüfsummen erkennen lokale Abweichungen. Bei der Übernahme neuer Bibliotheken zusätzlich die Herkunft anhand der offiziellen Pakete prüfen.
