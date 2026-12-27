# Schwärzung und PDF-Erzeugung

[Dokumentation](../README.md) · [Bedienung](../bedienung/schwaerzen.md) · [Suchverfahren](#wie-die-suche-vorschläge-erzeugt) · [PDF-Export](#export-einer-neuen-pdf)

Beim Bearbeiten liegen Markierungen als Rechtecke über einer Vorschau.
Erst beim Export überschreibt die Anwendung die betroffenen Bildpunkte und
baut eine neue PDF auf. Die Originaldatei bleibt unverändert. Entscheidend
für den Schutz der Inhalte sind damit zwei getrennte Fragen. Decken die
gewählten Rechtecke alles Vertrauliche ab? Welche Daten übernimmt der Export?

## Vom Dokument zur Markierung

`setupRedaction()` in [redact.js](../../src/redact.js) öffnet eine einzelne PDF
über `openLocalPdf()`. Es liest alle Seiten nacheinander, merkt sich ihre
Größen und erfasst vorhandene PDF-Annotationen vom Typ `Redact` anhand
ihrer umschließenden Rechtecke. Diese kommen als Markierungen in den
Editor und können dort wie andere Markierungen entfernt werden.

Alle Werkzeuge verwenden `{page, x, y, w, h}`. Die Seite zählt ab 1.
Position und Größe sind Bruchteile der Breite und Höhe des sichtbaren,
bereits gedrehten Seitenausschnitts. Der Ursprung liegt links oben.
So beschreibt `x = 0.25` dieselbe Stelle bei jeder Zoomstufe und
Renderauflösung. Zuschläge an den Worträndern können die Seitengrenze
überschreiten. Der Export begrenzt sie vor der Umrechnung in Pixel.

| Textquelle beim Öffnen | Wie entstehen die Wortrechtecke? |
| --- | --- |
| PDF-Text | `redactionWords()` kombiniert die Transformationen von Viewport und Textlauf. Es schätzt die Position jedes Wortes aus gemessenen Teilbreiten im Verhältnis zur Gesamtbreite, berücksichtigt die Schreibrichtung und ergänzt einen Sicherheitsrand. Vertikale Schriften und Läufe ohne brauchbare Maße werden übersprungen. |
| Deutsche OCR (Voreinstellung) | `redactionRaster()` rendert jede Seite ohne Annotationen. `redactionOCR()` übernimmt Tesseracts Wortrechtecke mit einem Rand von 16 % der Worthöhe, mindestens aber drei Pixeln. |

`pages[n - 1]` enthält die Wörter in Lesereihenfolge. Zu jedem Wort gehören
sein Suchschlüssel und die Start- und Endposition in der normalisierten
Zeichenfolge der Seite. Das Set `marks` enthält die ausgewählten Wortobjekte
und freien Rechtecke. `automatic` hält fest, welche Markierungen von den
aktuellen Regeln oder der Begriffsliste stammen.

## Wie die Suche Vorschläge erzeugt

### Suchbegriffe und Textauswahl

`redactionKey()` normalisiert nach NFKC, wandelt in Kleinbuchstaben um,
ersetzt „ß“ durch „ss“ und entfernt Leerraum, weiche Trennstriche und
Leerzeichen ohne Breite. So stimmen „Straße“ und „STRASSE“ überein.
`redactionMatches()` sucht Teilzeichenfolgen über Wort- und Textlaufgrenzen
hinweg innerhalb einer Seite, etwa eine aufgeteilte E-Mail-Adresse.
Alle überschnittenen Wörter werden vollständig markiert. Das kann auch
Teile eines längeren Wortes erfassen, die über den Suchbegriff hinausgehen.

Bei einer manuellen Textauswahl bildet `draft()` den Bereich vom getroffenen
Wort bis zum nächstgelegenen Wort am Ende der Geste. `markAll()` sucht
wahlweise weitere Vorkommen und kann den Begriff einmalig in die Liste
aufnehmen. Die Liste liegt unverschlüsselt unter
`pdfCompare.redactionTerms.v1`, die aktivierten Regeln unter demselben
Schlüssel mit dem Zusatz `.patterns`. Ohne verfügbaren Browserspeicher
bleiben die Einstellungen in der Sitzung. Die TXT-Sicherung enthält die
Begriffe im Klartext.

### Regeln für personenbezogene Angaben

[redact_patterns.js](../../src/redact_patterns.js) bildet in `patternMatches()`
Zeilen aus den Wortpositionen und ordnet jedem Wort ein Zeichenintervall
zu. Reguläre Ausdrücke suchen unter anderem Namen, Anschriften, Telefonnummern,
E-Mail-Adressen, IBAN und Datumsangaben. Beim Ausblenden ungeeigneter Textteile ersetzt
`blankMatch()` jedes Zeichen durch einen Platzhalter. Dadurch bleiben die
Intervalle für die Rückübersetzung in Wortrechtecke gültig.

- Im Kontextmodus liefert etwa „Frau Müller“ den Namen „Müller“. Bestimmte
  so erkannte Namen werden auch alleinstehend im Dokument gesucht.
  Der erweiterte Modus erfasst zusätzlich mögliche Namen ohne Anrede.
- Für Telefon und Anschrift werden Datumsangaben ausgeblendet. Die
  Adresssuche schließt zudem Paragraphenangaben aus, damit z. B. eine
  Paragraphennummer nicht als Postleitzahl gilt.
- `applyTerms()` vereinigt die Regeltreffer mit expliziten Suchtreffern.
  Die Ausschlüsse der Regeln gelten nur für die Heuristik. Eine ausdrücklich
  gesuchte Zeichenfolge kann also auch in einer ausgeschlossenen Passage
  markiert werden.

### Wiederkehrende Bildbereiche

[redact_images.js](../../src/redact_images.js) sucht mit `findRedactionAreas()`
beispielsweise ein Logo an verschiedenen Positionen, auch auf der
Ausgangsseite. Die Suche rendert pro Seite ein eigenes Bild mit einem
Budget von rund 640.000 Pixeln ohne die Markierungen der Vorschau.

1. `areaImage()` bildet aus der Helligkeit ein Summenbild. Damit lässt sich
   der Mittelwert einer rechteckigen Rasterzelle aus vier Einträgen berechnen.
2. `areaTemplate()` beschreibt die Auswahl durch ein grobes und ein feines
   Raster. Bei weniger als acht Pixeln auf einer Achse oder zu geringem
   Kontrast bleibt nur die ursprüngliche Auswahl erhalten.
3. `similarAreas()` verschiebt die Vorlage in mehreren Größen über die Seite.
   Nach einer Kontrastprüfung vergleicht `areaScore()` die Helligkeitsmuster
   per mittelwertfreier normierter Kreuzkorrelation. Kleine Änderungen
   der Belichtung und des Kontrasts beeinflussen das Ergebnis dadurch weniger.
4. Die besten groben Kandidaten je Umgebung werden im feineren Raster
   nachjustiert. Die Toleranz bestimmt die Mindestkorrelation und die
   geprüfte Größenabweichung in Schritten von fünf Prozent.

| Toleranz im Editor | Mindestkorrelation | Größenabweichung |
| --- | ---: | ---: |
| Niedrig (`strict`) | 0,93 | ±5 % |
| Mittel (`normal`) | 0,80 | ±10 % |
| Hoch (`loose`) | 0,67 | ±15 % |

Die Treffer werden nach Ähnlichkeit sortiert. Liegt der Mittelpunkt eines
Treffers bereits in einem übernommenen Bereich, entfällt er. Die übrigen
Rechtecke erhalten einen kleinen Rand. Das Verfahren sucht ein ähnliches
Bildmuster. Eine gedrehte Vorlage oder ein stark verändertes Logo kann
unentdeckt bleiben.

## Markierungen bearbeiten und Änderungen zurücknehmen

[redact_view.js](../../src/redact_view.js) hält die Seitenplätze beim Scrollen
stabil. Ein `IntersectionObserver` verwaltet die nahe gelegenen Seiten.
Die Ansicht rendert davon jeweils eine, bevorzugt in der Nähe der aktuellen
Seite, mit einem Budget von rund 2,2 Millionen Pixeln. Entfernte Seiten
verlieren ihr Canvas. Sobald ein zweiter Finger hinzukommt, verwirft der
Editor die angefangene Auswahl und wechselt für diese Geste zur Navigation.

`change()` protokolliert hinzugefügte, entfernte und ausdrücklich manuell
bestätigte Markierungen als einen Schritt. Im Entfernen-Modus zählt beim
Antippen die oberste getroffene Markierung, beim Aufziehen der Mittelpunkt
jedes Rechtecks im Rahmen. Eine ganze Gruppe kann so gemeinsam
wiederhergestellt werden. Beim erneuten Anwenden der Liste ersetzt
`applyTerms()` die automatischen Treffer, erhält manuelle Auswahlen und
leert den Bearbeitungsverlauf. Änderungen entwerten einen bereits erzeugten
Download über `clearDownload()`.

## Export einer neuen PDF

Nach Bestätigung gruppiert der Handler von `redSave` die Markierungen nach
Seite. Für die standardmäßig aktivierte durchsuchbare Kopie startet er
einen **neuen OCR-Worker**. [redact_pdf.js](../../src/redact_pdf.js) verarbeitet
in `redactedPdf()` jeweils eine Seite.

```mermaid
flowchart TD
    Page["Sichtbare PDF-Seite"] --> Raster["redactionRaster ohne Annotationen"]
    Raster --> Clean["cleanPixels"]
    Masks["Rechtecke der Seite"] --> Clean
    Clean --> Black["RGB-Streifen mit schwarzen Masken"]
    Black --> Image["Deflate-komprimiertes Seitenbild"]
    Clean --> White["Canvas mit weißen Masken"]
    White -->|Durchsuchbare Kopie| OCR["Neue OCR"]
    OCR --> Filter["Überlappende Wörter verwerfen"]
    Masks --> Filter
    Filter --> Text["Unsichtbarer Text"]
    Image --> PDF["Neue PDF 1.7"]
    Text -.-> PDF
```

1. **Rendern.** `redactionRaster()` zeichnet den sichtbaren Ausschnitt auf
   weißem Hintergrund mit `AnnotationMode.DISABLE`. Damit entfallen auch
   Darstellungen von Formularfeldern. Die Auflösung ist auf Faktor 3,
   5.000 Pixel je Kante und rund sechs Millionen Pixel je Seite begrenzt.
   Eine Transformation gleicht die Rundung auf ganzzahlige Canvas-Maße aus.
2. **Pixel überschreiben.** `cleanPixels()` schneidet jede Maske mit der
   sichtbaren Seite, verwirft leere Schnitte und rundet die Grenzen nach
   außen. Das verhindert unter anderem, dass negative Indizes am Ende
   eines Speicherbereichs schreiben. Die Funktion verarbeitet bis zu
   96 Bildzeilen pro Schritt. Im RGB-Datenstrom setzt sie maskierte Pixel
   auf Schwarz und komprimiert ihn verlustfrei mit `CompressionStream('deflate')`.
   Auf dem Canvas setzt sie dieselben Stellen auf Weiß, damit schwarze
   Balken bei der OCR nicht mit benachbarten Buchstaben verschmelzen.
3. **Optional Text erzeugen.** Erst nach der Bereinigung liest
   `searchableLayer()` das Canvas erneut. Es verwirft Wörter mit ungültiger
   Größe oder Überschneidung mit einer Maske und setzt den übrigen Text
   unsichtbar in die PDF (Textmodus `3 Tr`, Helvetica mit WinAnsi und
   Unicode in `ActualText`). Ohne diese Option bleibt das Seitenbild allein.
4. **PDF schreiben.** Der eigene Writer erzeugt Katalog und Seitenbaum,
   dann je Seite ein Seitenobjekt, Zeichenanweisungen und ein RGB-Bild.
   Hinzu kommen ggf. das Schriftobjekt sowie die Querverweistabelle und der
   Trailer. Die komprimierten Teile bleiben bis zur Ausgabe als Blob im
   Speicher. Nach einem Abbruch gibt der Editor keinen Download frei.

Die Kopie übernimmt keine ursprünglichen Objektströme, versteckten
Textschichten, Anhänge oder Metadaten. Auch Vektorgrafiken gehen in das
Seitenbild ein. **Sichtbare, unzureichend abgedeckte Inhalte bleiben
lesbar** und können erneut als Text erkannt werden. Die Kontrolle muss
deshalb das Bild und bei aktivierter OCR auch den extrahierten Text umfassen.
[tests/redaction_pixels.mjs](../../tests/redaction_pixels.mjs) prüft beide
Pixelpfade einschließlich der Seitengrenzen.
[tests/redaction.py](../../tests/redaction.py) untersucht zusätzlich die
Objekte und dekomprimierten Bilddaten der tatsächlich heruntergeladenen PDF.
