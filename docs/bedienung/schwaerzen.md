# Eine PDF schwärzen

[Dokumentation](../README.md) · [Schnellstart](../../README.md#schnellstart) · [Zwei PDFs vergleichen](vergleichen.md)

Mit **PDF schwärzen** bearbeitest du eine einzelne Datei. Ein geöffneter
Vergleich bleibt erhalten. Du legst zuerst fest, was verschwinden soll.
**Erst beim Export entsteht die geschwärzte Kopie.** Das Original bleibt
unverändert.

[Automatik](#namen-und-andere-angaben-finden) · [Logos](#logos-und-briefköpfe-finden) · [Korrekturen](#markierungen-prüfen-und-korrigieren) · [Export](#kopie-erstellen-und-kontrollieren)

## Datei öffnen

1. Wähle die Textquelle, dann **PDF auswählen**. Der voreingestellte Modus
   **Bild lesen (OCR · Deutsch)** erfasst auch Text in Bildern. Bei gut
   kopierbarem Text ist **PDF-Text** schneller. Die Auswahl gilt für das
   Textwerkzeug und die Automatik.
2. Prüfe die Vorschau. Die App übernimmt vorhandene Schwärzungsvorschläge
   der PDF als Rechtecke. Bei mehreren Teilflächen kann auch der Zwischenraum
   markiert sein. Andere Anmerkungen und Formularfelder fehlen in der
   Vorschau. **Dadurch kann zuvor verdeckter Text wieder sichtbar werden.**
3. Wähle **Text** für Wörter oder **Bereich** für Bilder und frei gewählte
   Flächen. Zum Blättern und Kontrollieren wechsle zurück auf **Scrollen**.

## Namen und andere Angaben finden

Unter **Automatik & Liste** kannst du Regeln einzeln oder mit **Alle wählen**
aktivieren. Anfangs sind sie ausgeschaltet. **Speichern & anwenden** berechnet
die automatischen Markierungen auf allen Seiten neu, merkt sich die Auswahl
und setzt den Rückgängig-Verlauf zurück.

| Regel | Worauf du achten solltest |
| --- | --- |
| **Namen & Anreden** | Die Suche beginnt mit **Vorsichtig**. Bei „Sehr geehrter Herr Meier“ wird „Meier“ markiert. Namen aus solchen Treffern können auch an anderen Stellen markiert werden. **Erweitert** sucht zusätzlich frei stehende Namen wie „Max Mustermann“. Diese zusätzlichen Treffer lösen keine Suche nach einzelnen Bestandteilen aus. |
| **Anschriften** | Die Regel sucht deutsche Straßen mit Hausnummer, Postfächer und Postleitzahlen mit Ort. Paragraphenangaben wie „§ 182 BGB“ werden möglichst übersprungen. |
| **E-Mail-Adressen**, **Telefonnummern**, **IBAN**, **Datumsangaben** | Die Suche erfasst typische Schreibweisen. Bei der Telefon- und Anschriftensuche werden erkannte Datumswerte ausgespart. Für diese Werte gibt es die eigene Datumsregel. |

**Die Automatik kann Angaben übersehen oder zu viel markieren.** Kontrolliere
einzelne Namen, seltene Schreibweisen und Zeilenumbrüche. Auch gewöhnliche
Substantive können wie Namen aussehen.

### Eigene Begriffe und einzelne Vorkommen

- Schreibe bekannte Angaben in die Liste, einen Begriff pro Zeile. Die Suche
  ignoriert Leerraum und Großschreibung, behandelt ß wie ss und bleibt
  innerhalb einer Seite. Auch bei einem Teiltreffer wird das ganze Wort
  markiert. Eigene Begriffe wirken unabhängig von den Regeln.
- Um ein bestimmtes Wort zu markieren, tippe unter **Text** darauf oder ziehe
  über mehrere Wörter. Wähle **Nur hier schwärzen**, **Alle Vorkommen schwärzen**
  oder **Alle Vorkommen schwärzen und in Begriffsliste aufnehmen**. Mit **↶**
  nimmst du die Markierungen zurück. Der Listeneintrag bleibt bestehen.
- Liste und Regelauswahl bleiben unverschlüsselt im Browser. Bei gesperrtem
  Speicher gelten sie nur in dieser Sitzung. Mit **Als TXT sichern** und
  **Liste laden** überträgst du Begriffe als Klartext. **Im neuen Tab öffnen**
  zeigt die Liste an. Zum Löschen leere die Liste und speichere sie erneut.

## Logos und Briefköpfe finden

1. Ziehe unter **Bereich** ein Rechteck mit etwas Rand um das Logo. Diese
   Stelle ist damit bereits markiert.
2. Wähle **Alle Vorkommen schwärzen**. Starte mit **Mittel**. **Niedrig**
   verlangt eine engere Übereinstimmung. **Hoch** findet auch stärkere
   Abweichungen und kann mehr falsche Treffer liefern.
3. Kontrolliere die Treffer und ihre Ränder. Stark gedrehte, sehr kleine
   oder gleichförmige Vorlagen können fehlen. Mit **↶** nimmst du alle
   zusätzlichen Treffer gemeinsam zurück und kannst die Toleranz ändern.

## Markierungen prüfen und korrigieren

**Durchsehen** zeigt alle Markierungen durchscheinend an. Prüfe jede Seite.
Zoome besonders bei Spalten, Sonderzeichen und vertikaler Schrift hinein.
Wenn Buchstaben über den Rand ragen, ziehe einen größeren **Bereich** auf.

- Unter **Scrollen** kannst du eine Markierung mit Rückfrage entfernen.
  Unter **Entfernen** genügt ein Antippen. Ziehst du einen Rahmen auf,
  werden alle Markierungen mit Mittelpunkt im Rahmen hervorgehoben und
  beim Loslassen entfernt. **↶** macht den letzten manuellen Schritt rückgängig.
- Mit zwei Fingern verschiebst oder vergrößerst du den Ausschnitt. Die App
  bricht eine laufende Auswahl ab, sobald der zweite Finger hinzukommt.
  Mit **Seitenhöhe** oder **Seitenbreite** passt du die Ansicht wieder ein.

## Kopie erstellen und kontrollieren

1. Öffne **Exportieren …**. Mit **Durchsuchbare Kopie für Textsuche und KI**
   erkennt die App Text aus den bereits bereinigten Seitenbildern neu. Ohne
   diese Option besteht die Kopie aus reinen Bildern.
2. Wähle **PDF erstellen → Im neuen Tab öffnen**. Kontrolliere die sichtbaren
   Seiten. Prüfe bei einer durchsuchbaren Kopie auch den kopierten Text
   und suche nach vertraulichen Angaben. Die neue OCR kann Wörter verwechseln,
   auslassen oder in anderer Reihenfolge lesen.
3. **PDF sichern** lädt `Geschwaerzt.pdf` herunter. Gib nur die geprüfte Kopie
   weiter. Achte auch auf indirekte Hinweise, die Personen erkennbar machen.

Die Kopie enthält keine ursprünglichen Textschichten, Kommentare, Anhänge,
Metadaten, Formulare oder Ebenen. Links, Signaturen und Passwortschutz
entfallen. Viele Seitenbilder können viel Arbeitsspeicher benötigen.

[Wie die Anwendung Markierungen in Bildpunkte und durchsuchbaren Text umsetzt](../technik/schwaerzung.md#export-einer-neuen-pdf)
