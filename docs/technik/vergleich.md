# Vom PDF zur Fundstelle

[Dokumentation](../README.md) · [Architektur](architektur.md) · [Textquellen](#textquellen-und-ocr) · [Wortvergleich](#wortvergleich-im-worker) · [Bildvergleich](#seitenzuordnung-und-pixelvergleich)

Ein neuer Absatz in B kann den Folgetext von Seite 2 auf Seite 3 verschieben.
Für den **Inhaltsvergleich** bleibt dieser Text gleich, solange seine Tokenfolge
gleich bleibt. Beim **Seitenbild** weichen die Pixel beider Seiten voneinander ab.
Beide Verfahren verwenden die eingelesenen Dokumente, beantworten aber
unterschiedliche Fragen.

## Ablauf und Zustand

In [app.js](../../src/app.js) führen Dateiauswahl und Drag-and-drop zu `load()`.
Eine Promise-Kette serialisiert die Aufrufe von `openFiles()`. Für jede Datei
liest die Anwendung die Bytes, berechnet die [Dateikennung](pruefstaende.md#dateiformat)
und wartet auf `openLocalPdf(...).promise`. Erst nach erfolgreichem Öffnen
ersetzt sie das Dokument, räumt den bisherigen Ladeauftrag auf und löscht
die Bewertungen des Paares. Randvorgabe, erzwungene OCR-Seiten und Textcaches
werden nur für das ersetzte Dokument zurückgesetzt.

```mermaid
sequenceDiagram
    participant App as app.js
    participant Read as compare.js und pipeline.js
    participant OCR as ocr.js
    participant Worker as Vergleichsworker
    participant UI as Ergebnisliste
    App->>App: analyze · bisherige Ansicht leeren und Eingaben sperren
    opt PDF-Text oder Automatik
        App->>Read: extract für fehlende Textschichten im Cache
        Read-->>App: raw
    end
    App->>Read: readPages · Textquelle je Seite bestimmen
    Read->>OCR: scanBoth für offene OCR-Seiten
    OCR-->>Read: scanCache ergänzt
    Read-->>App: sourcePages
    App->>Read: commonEdges, pairPages und tokenize
    Read-->>App: Seitenpaare, Token und ausgeschlossene Zeilen
    alt Beide Tokenfolgen enthalten Text
        App->>Worker: compareText sendet reduzierte Token und Gruppierungsoption
        Worker-->>App: align liefert Änderungsgruppen
        App->>UI: classify, keyFor, prepareReview und more
    else Mindestens eine Tokenfolge ist leer
        App->>UI: Warnung und Verweis auf Seitenbild
    end
    App->>App: Eingaben wieder freigeben
```

Sobald beide Dokumente vorliegen, legt `openFiles()` vorläufige Seitenpaare
an und startet `analyze()`. Auch Änderungen an Textquelle, Randfilter,
Silbentrennung oder Gruppierung starten diese Analyse. `reset()` entfernt
abgeleitete Ergebnisse und beendet ausstehende Zweitlesungen über eine
Warteschlange. Die separat gehaltenen Bewertungen bleiben bei einer
Neuberechnung über ihren Schlüssel zuordenbar. `lock(false)` im
`finally`-Block gibt die Oberfläche auch bei Fehler oder Abbruch wieder frei.

### Welche Daten liegen wo?

Für A gilt `k = 0`, für B `k = 1`. PDF.js zählt die Seiten ab 1.
Die Zeilen von Seite `n` liegen am Array-Index `n - 1`.

| Variable | Inhalt |
| --- | --- |
| `docs[k]`, `tasks[k]` | PDF.js-Dokument und zugehöriger Ladeauftrag |
| `raw[k]`, `scanCache[k]` | Seiten mit extrahierten PDF-Zeilen bzw. bereits erkannten OCR-Zeilen |
| `forced[k]`, `pageOCR[k]` | Explizit zur OCR gewählte Seiten bzw. alle für diesen Durchlauf per OCR zu lesenden Seitennummern |
| `sourcePages[k]` | Je Seite die ausgewählte Zeilenliste mit Seitenverhältnis `ratio` |
| `streams[k]` | Durchgehende Folge von Token mit Text, Absatz und Bezug zum Original |
| `changes` | Gruppen von Änderungsbereichen in beiden Tokenfolgen, ergänzt um Klassifikation und Prüfdaten |
| `pagePairs` | Geordnete Paare physischer Seitennummern mit `null` für eine fehlende Gegenseite |

## Textquellen und OCR

[compare.js](../../src/compare.js) liest in `extract()` die Elemente aus
`getTextContent()` in der Reihenfolge von PDF.js. Die Umrechnung in den
Viewport liefert die Position auf der sichtbaren Seite. Ein Zeilenende oder
ein vertikaler Abstand von mehr als 55 % der aktuellen Elementhöhe trennt
Zeilen. Horizontale Lücken können Leerzeichen ergänzen. Die Funktion
normalisiert Text mit Unicode NFKC und entfernt weiche Trennstriche und
Leerzeichen ohne Breite. Die Lesereihenfolge bei Spalten hängt damit von
den gelieferten Elementen ab.

[pipeline.js](../../src/pipeline.js) legt in `readPages()` die Quelle für jede
Seite fest.

- **OCR** ist voreingestellt. Alle Seiten werden aus dem Bild gelesen.
  `analyze()` gibt die PDF-Textcaches frei.
- **PDF-Text** nutzt die extrahierten Zeilen. Explizit erzwungene OCR-Seiten
  haben Vorrang. Die übrigen Einträge im OCR-Cache werden verworfen.
- **Automatisch** prüft jede Seite mit `suspicious()` aus [ocr.js](../../src/ocr.js).
  Leerer Text, Ersatzzeichen, bestimmte ungewöhnliche Zeichenfolgen oder
  viele Buchstaben außerhalb des erwarteten deutschen Zeichensatzes lösen
  OCR aus. Auch korrekt extrahierter fremdsprachiger Text kann so auffallen.

`scanBoth()` berechnet die noch fehlenden Seiten. `scanPage()` rendert sie
mit höchstens dreifacher Skalierung (216 dpi bei üblicher PDF-Einheit),
rund sechs Millionen Pixeln und höchstens 5.000 Pixeln pro Kante. Tesseract
verwendet die automatische Seitensegmentierung (Modus 3). Aus den erkannten
Blöcken entstehen Zeilen und Wortrechtecke. Liefert Tesseract nur Fließtext,
bleibt dieser vergleichbar, allerdings ohne genaue Positionen.

**Parallelität und Abbruch.** Sind in beiden Dokumenten Seiten offen, ist
die Option aktiv und meldet das Gerät mindestens vier logische Prozessoren,
kann je ein Worker pro PDF laufen. Ein gemeldeter Speicherwert unter 4 GB
verhindert das. Jeder Worker liest seine Seiten in aufsteigender Reihenfolge.
Scheitert ein paralleler Auftrag, wiederholt `scanBoth()` nach
`Promise.allSettled()` nur die noch fehlenden Seiten des betroffenen
Dokuments seriell. Ein Stopp setzt
`cancelled`. Laufende Seiten dürfen fertig werden, ihre Ergebnisse bleiben
im Speicher. „Fortsetzen“ ruft erneut `analyze()` auf und nutzt den Cache.

## Von Zeilen zu Token

1. **Randzeilen prüfen.** Bei aktivem Filter haben manuelle Prozentgrenzen
   pro Dokument Vorrang. Die Automatik betrachtet als Rand markierte Zeilen
   oben und unten. `isPageNumber()` verlangt eine zur physischen Seite
   passende Nummer und eine entsprechend fortlaufende Nachbarzeile.
   `commonEdges()` zählt kurze Randtexte je Rand und Seite nur einmal.
   Ein Text muss auf mindestens drei und mindestens 55 % der Seiten von A
   stehen und in B genau gleich oft vorkommen.
2. **Token bilden.** `tokenize()` trennt Buchstabenfolgen einschließlich
   kombinierender Zeichen, Zahlenfolgen und einzelne sonstige Zeichen.
   Leerraum geht in die spätere Textdarstellung ein. Nummerierungen,
   vertikale Abstände und Satzenden helfen bei der Absatzbildung. Bei
   aktivierter Glättung kann etwa „Zah-“ am Zeilenende mit „lung“ auf der
   Folgezeile zu einem Token werden, auch über eine Seitengrenze hinweg.
3. **Position behalten.** Ein Token enthält unter anderem `s` (Text),
   `para`, `row`, `offset`, `p` und `end` (erste und letzte Seite).
   Für ein zusammengefügtes Wort kann es mit `lastPos`, `lastHt` und
   `lastBox` auch das zweite Fragment verorten. `wordBox()` verwendet
   OCR-Rechtecke oder schätzt bei geeignetem horizontalem PDF-Text die
   Zeichenpositionen anhand gemessener Breiten innerhalb eines Textlaufs.
   Fehlt das Wortrechteck, kann die Ansicht noch die Zeile markieren.

`showAudit()` macht ausgeblendete Zeilen und die verwendete Quelle pro Seite
sichtbar. Schon eine einzelne Seite ohne verbleibende Token löst eine
Warnung aus. Sind beide Dokumente insgesamt auswertbar, wird der restliche
Text trotzdem verglichen. Eine gezielte Neulesung löscht den betreffenden
Cache-Eintrag, setzt die Seite in `forced[k]` und startet die Analyse neu.

## Wortvergleich im Worker

`compareText()` setzt den Inhalt von `#diffLib` (jsdiff), den Quelltext
von `align()` und einen Nachrichtenhandler zu einem Blob-Worker zusammen.
Er erhält je Token nur `s`, `para` und `first` sowie die Gruppierungsoption.
Die Geometrie bleibt im Hauptthread. Nach Abschluss oder Fehler beendet
`finally` den Worker und widerruft die URL. **Bei Änderungen an `align()`**
müssen zusätzliche Hilfsfunktionen im Worker verfügbar sein. Der gemeinsame
Gültigkeitsbereich des Hauptskripts ist dort unerreichbar.

- `align()` verwendet in beiden Folgen eindeutige Zahlen mit erkannten
  Einheiten wie „100 EUR“ als Anker, sofern Reihenfolge und Abstand passen.
  Zwischen den Ankern überspringt `chunk()` gleiche Anfänge und Enden.
- Für den Rest gilt pro Aufruf von `Diff.diffArrays()` ein Limit von
  1.200 Editierschritten und 650 ms. Liefert jsdiff kein Ergebnis, sucht
  der Code nahe der Mitte eine gemeinsame Folge von sechs Token, die im
  B-Teil genau einmal vorkommt. Damit teilt er den Bereich rekursiv auf.
  Ohne Anker oder bei erreichter Tiefengrenze von 15 bleibt der gesamte
  Rest als eine Änderung erhalten.
- Bei mehrdeutigen Einfügungen oder Löschungen kann die Grenze an einen
  Zeilenanfang oder ein Paragraphenzeichen zurückrücken. Bei aktiver
  Gruppierung fasst `align()` benachbarte Änderungen zusammen, wenn sie
  auf beiden Seiten im jeweiligen Absatz liegen.

### Beispiel mit Tokenindizes

Für den Satz aus dem [Vertragsbeispiel](entwicklung.md#das-vertragsbeispiel-nachstellen)
zählen wir hier ab dem ersten Wort des Satzes. Im Dokument zählt der Worker
ab dem ersten Token der gesamten Datei.

| Index | 0 | 1 | 2 | 3 | 4 |
| --- | --- | --- | --- | --- | --- |
| A | Zahlbar | in | 12 | Tagen | . |
| B | Zahlbar | in | 15 | Tagen | . |

Der Bereich `[2, 3, 2, 3]` bezeichnet die halboffenen Intervalle
`A[2:3]` und `B[2:3]`. Er steht als einziger Bereich in einer Gruppe.
Bei einer reinen Einfügung wäre das A-Intervall leer. `describe()` setzt
dann einen Anker am Kontext, damit auch A eine sinnvolle Position zeigt.

`classify()` setzt hier das Zahlenmerkmal. Die Funktion erkennt auch
Verschiebungen. Kommt dieselbe Tokenfolge mit mindestens zwölf Zeichen
im zusammengesetzten Text genau einmal als Löschung und einmal als
Einfügung vor, verweisen die beiden Gruppen aufeinander. `item()` und `describe()` liefern
Typ, Seiten, Text mit markierten Abschnitten und Anker für die
[Ansichten und Prüfhinweise](pruefstaende.md). Im Beispiel erkennt
`prepareReview()` am Kontext „Tagen“ den Hinweis „Frist“.

## Seitenzuordnung und Pixelvergleich

`pairPages()` in [pipeline.js](../../src/pipeline.js) setzt den Text jeder Seite
außerhalb der automatisch bestimmten Randzonen zusammen und vereinheitlicht
Leerraum. Identische Seitentexte ab zwölf Zeichen dienen als Anker, wenn sie
in jedem Dokument genau einmal vorkommen und in der richtigen Reihenfolge
liegen. Dazwischen paart `fill()` der Reihe nach. Liegt zwischen zwei
unveränderten Seiten nur in B ein neues Blatt, entstehen zum Beispiel
`[[1, 1], [null, 2], [2, 3]]`. Ohne Zuordnung werden Seiten direkt nach
Nummer gepaart. Die manuellen Textränder spielen hier keine Rolle.

[visual.js](../../src/visual.js) rendert in `compare()` beide Seiten auf eine
gleich große weiße Fläche. Eine fehlende Seite bleibt weiß. Abweichende
Größen und fehlende Seiten werden gesondert gemeldet. `diff()` zählt Pixel,
deren größte absolute RGB-Kanaldifferenz die Toleranz überschreitet.
Die gewichtete Helligkeitsdifferenz bestimmt die Farbe (Rot für dunkleres
A, Grün für dunkleres B, Violett für ähnliche Helligkeit). Bei geänderter
Toleranz genügen die zwischengespeicherten Bilder. `show()` durchsucht
bei Bedarf zyklisch bis zu alle Paare. Das PNG enthält die gewählte
Canvas-Ansicht des aktuellen Paars.
