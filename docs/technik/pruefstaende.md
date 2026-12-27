# Ansichten, Prüfstände und Berichte

[Dokumentation](../README.md) · [Vergleich](vergleich.md) · [Dateiformat](#dateiformat) · [Berichte](#berichte)

Alle Ansichten beziehen sich auf die [Änderungsgruppen](vergleich.md#wortvergleich-im-worker) in `changes`. Ihre laufende
Nummer dient der Navigation. Für die spätere Zuordnung einer Entscheidung
braucht die Anwendung weitere Merkmale. Ein neu eingefügter Absatz kann
schließlich alle folgenden Nummern verschieben.

## Drei Merkmale einer Fundstelle

| Feld | Bildung | Verwendung |
| --- | --- | --- |
| `g.key` | `keyFor()` in [app.js](../../src/app.js) serialisiert für jeden Bereich und beide Seiten die Seite, vertikale Position, Zeichenposition in der Zeile und geänderten Token. Bei einer Lücke am Ende dient das letzte Token als Bezug. | Wiedererkennen derselben Stelle, etwa beim Laden des Prüfstands |
| `g.signature` | `prepareReview()` in [review.js](../../src/review.js) serialisiert die geänderten Texte aus A und B je Teiländerung ohne Ortsangaben. | Gleichartige Änderungen gruppieren, gemeinsam bewerten und Kandidaten für die Übernahme finden |
| `g.context` | SHA-256 über die serialisierten Textausschnitte beider Seiten einschließlich bis zu sechs Token vor und nach jeder Änderung | Gleiche Änderungen in unterschiedlicher Umgebung unterscheiden |

Wird an drei Stellen „12“ durch „15“ ersetzt, kann die Signatur dreimal
gleich sein. Eine Sammelbewertung über `identical` erfasst nach Bestätigung
alle drei Stellen, auch bereits bewertete. Bei der Übernahme in eine neue
Fassung hilft der Kontext, eine einzelne Stelle wiederzufinden.

`prepareReview()` prüft den Wortlaut mit regulären Ausdrücken auf Negation,
Verpflichtung, Betrag, Prozent, Frist und Datum. Bei geänderten Zahlen darf
auch die Umgebung die letzten vier Hinweise auslösen. Diese Hinweise dienen
der Filterung. Die Entscheidung bleibt beim Prüfenden.

## Ansichten und Speicherverbrauch

- **Liste.** `more()` in [app.js](../../src/app.js) erzeugt standardmäßig
  40 weitere Karten. `visibleGroup()` in [projects.js](../../src/projects.js)
  kombiniert Art, Suchtext, Hinweise, Lesezeichen und Status. Die Übersicht
  berücksichtigt auch noch nicht gerenderte Gruppen. `commitComment()`
  aktualisiert gezielt die Kartenbeschriftung und filtert bei aktiver Suche
  erneut.
- **Zweite OCR-Lesung.** `review()` in [ocr.js](../../src/ocr.js) beobachtet
  geeignete OCR-Fundstellen per `IntersectionObserver`. In der Nähe des
  sichtbaren Bereichs rendert `clip()` auf beiden Seiten ein einzelnes Wort
  oder eine Zeile neu. Ein eigener Worker liest diese Ausschnitte nacheinander
  (Segmentierungsmodus 8 bzw. 7). Gleiche Bilddaten oder übereinstimmende
  nicht leere Lesungen können einen OCR-Fehlalarm nahelegen. Der Hinweis
  `g.proof` ändert weder Token noch Bewertung.
- **Detailfenster.** `openSource()` in [viewer.js](../../src/viewer.js) öffnet
  zwei Ausschnitte am jeweiligen Anker. `renderPanel()` bricht alte
  Renderaufträge ab und prüft nach asynchronen Schritten die Ansichtskennung
  `previewId` sowie die Sequenznummer des Panels. `paintPanel()` zeichnet
  Markierungen auf eine Kopie des gerenderten Originals. `preloadNext()` in
  [gestures.js](../../src/gestures.js) lädt nach 350 ms bei Bedarf die
  PDF.js-Zeichenanweisungen für die nächste offene Stelle vor.
- **Fortlaufende Originale.** `createBooks()` in [results.js](../../src/results.js)
  legt für jedes Seitenpaar gleich hohe Plätze an, auch bei einer fehlenden
  Gegenseite. Ein `IntersectionObserver` fordert nur nahe Seitenbilder an.
  `dropPage()` bricht ausstehende Renderaufträge ab und gibt den Canvas frei.
  Die farbigen Markierungen liegen als HTML-Elemente darüber. Ignorierte
  Stellen bleiben hier ausgeblendet.

`visitRows()` in `results.js` liefert für beide Ansichten und den Druck dieselben
Positionen. Bei einer Einfügung oder Löschung markiert es auf der leeren
Seite eine Bezugszeile. Bei einem getrennten Wort liefert es auch das
zweite Fragment. Ohne Positionsdaten kann eine Markierung fehlen, obwohl
der Textvergleich die Änderung gefunden hat.

Beim synchronen Scrollen merken sich `pinScroll()` bzw. `pinBooks()` die
aktuelle Ausrichtung beider PDFs. Die Detailansicht skaliert Abstände mit
den Seitengrößen, die fortlaufende Ansicht überträgt Pixelabstände zwischen
den gleich hohen Plätzen. Erwartete Scrollpositionen verhindern Rückkopplung.
Beim Zoomen mit zwei Fingern hält `pinchAnchors()` für jedes Dokument
den relativen Punkt auf der Seite unter der Geste fest. Damit bleibt auch
bei getrenntem Scrollen die jeweilige Leseposition erhalten.

## Dateiformat

[projects.js](../../src/projects.js) berechnet in `fingerprint()` für die
Originalbytes jedes Dokuments einen SHA-256-Wert. Bei fehlendem oder
fehlschlagendem `crypto.subtle.digest()` liefert das eingebettete
`js-sha256` dieselbe hexadezimale Kennung. Eine Umbenennung ändert sie
nicht. Schon eine Änderung der PDF-Metadaten kann sie ändern.

`projectData()` liefert für den Download `Vergleich.pdfcompare.json` und die
lokale Sicherung dasselbe JSON-Objekt. Die Formatnummer ist unabhängig
von der Programmversion.

| Felder in Format 1 | Bedeutung |
| --- | --- |
| `format`, `fileIds` | Zahl `1` und geordnetes Paar der Dateikennungen für A und B |
| `margins`, `method`, `forced` | Je Dokument `null` für Automatik oder Prozentpaar oben/unten, gemeinsame Textquelle und zwei Listen erzwungener OCR-Seiten |
| `flags` | Boolesche Werte in fester Reihenfolge für `join`, `edges`, `group`, `parallel`, `alignPages`, `syncScroll`, `allMarks` |
| `categories`, `ratings`, `notes` | Als Paare gespeicherte Maps für Kategorie und Farbe, Fundstellenschlüssel und Bewertung bzw. Kommentar |
| `ignored`, `stars`, `key` | Listen ignorierter und vorgemerkter Schlüssel sowie ggf. Schlüssel der ausgewählten Gruppe |
| `matches` | Für bewertete, kommentierte oder vorgemerkte Stellen je ein Eintrag mit `key`, `signature`, `context` und bisheriger Nummer `number` |

Die Datei enthält keine PDF-Bytes, gerenderten Seiten oder vollständigen
OCR-Caches. Sie enthält aber Klartext in Kommentaren, Schlüsseln und
Signaturen. Beim Erweitern des Formats ist insbesondere die Reihenfolge
von `flags` relevant. `loadProject()` prüft auch die genaue Länge.

### Laden oder auf eine neue Fassung übertragen

```mermaid
flowchart TD
    File["Prüfstand und geöffnete PDFs"] --> Action{"Gewählte Funktion"}
    Action -->|Laden| IDs{"A und B in gleicher Reihenfolge identisch?"}
    IDs -->|Nein| Reject["Laden ablehnen"]
    IDs -->|Ja| Restore["Einstellungen anwenden und Vergleich neu berechnen"]
    Restore --> Keys["Bewertungen über Schlüssel zuordnen"]
    Action -->|Übernehmen| Base{"A identisch und matches vorhanden?"}
    Base -->|Nein| Stop["Übernahme ablehnen"]
    Base -->|Ja| Candidates["Freie Stellen mit gleicher Signatur suchen"]
    Candidates --> Match{"Kontext eindeutig und Ziel frei?"}
    Match -->|Ja| Select["Treffer vorauswählen"]
    Match -->|Nein| Manual["Manuell zuordnen oder auslassen"]
    Select --> Confirm["Auswahl prüfen und bestätigen"]
    Manual --> Confirm
```

Beim **Laden** validiert `loadProject()` unter anderem Format, Kennungen,
Randwerte, Seitenzahlen, Kategorien und Kommentare. Nach `analyze()` stellt
`restoreState()` die gespeicherten Zuordnungen wieder her. Fehlen Schlüssel
für ignorierte Stellen, Bewertungen oder Notizen im neuen Ergebnis, erscheint
eine Warnung.

Bei der **Übernahme** in [workspace.js](../../src/workspace.js) muss nur A
unverändert sein. Ein älterer Prüfstand ohne `matches` lässt sich mit dem
ursprünglichen Paar laden und neu speichern. Als Ziel kommen nur offene
Stellen ohne eingetragene Bewertung, Notiz oder Lesezeichen infrage. Die
Kombination aus Signatur und Kontext muss in den alten Einträgen und den
neuen Gruppen eindeutig sein, damit ein Treffer vorausgewählt wird.
Ohne freien Kandidaten bleibt die Stelle unzugeordnet. Die Bestätigung
verhindert, dass zwei alte Stellen dasselbe Ziel erhalten.

### Verlauf und lokale Sicherung

`state()` gibt dem Set `ignored` Vorrang vor `ratings`. So kann eine frühere
Bewertung nach dem Aufheben des Ignorierens wieder sichtbar werden.
`remember()` sichert vor Änderungen einen Schnappschuss der Prüfdaten,
begrenzt den Verlauf auf 50 Einträge und leert den Wiederholungsstapel.
`stepHistory()` bewegt die Zustände zwischen den Stapeln. Dieser Verlauf
gilt nur für die Sitzung.

Bei aktivierter Sicherung bündelt `scheduleBackup()` Änderungen für 700 ms.
`flushBackup()` schreibt unter `pdf-compare:project:<ID-A>:<ID-B>` in
`localStorage`, unter anderem beim Ausblenden der Seite. Vor einer
Wiederherstellung stoppt `cancelBackup()` einen noch wartenden Schreibvorgang,
damit dieser die zu ladende Sicherung nicht überschreibt. Eigene Profile
liegen getrennt unter `pdf-compare:profiles`. Ist der Speicher gesperrt,
bleibt der Prüfstand als Datei nutzbar.

## Berichte

Die [Berichte](../bedienung/vergleichen.md#berichte-erstellen) verwenden
die Änderungsgruppen direkt. So erfasst der Export auch Stellen, für die
noch keine Karte im DOM existiert.

| Ausgabe | Umfang und Erzeugung |
| --- | --- |
| `Textvergleich.txt` | [app.js](../../src/app.js) exportiert alle nicht ignorierten Änderungen mit Status, Kommentar und ggf. bereits vorliegender Zweitlesung. |
| `Prüfbericht.html` | [projects.js](../../src/projects.js) erstellt aus DOM-Elementen einen eigenständigen Textbericht mit Dateikennungen, Status und markiertem Wortlaut. |
| Druckansicht | [print.js](../../src/print.js) ergänzt Prüfhinweise und gerenderte Originalausschnitte für verfügbare Positionen. `window.print()` übergibt die Ausgabe an den Druckdialog des Browsers. |

HTML- und Druckbericht verwenden `reportGroups()`. Standardmäßig sind auch
ignorierte Stellen enthalten. Die Option „nur Relevant“ beschränkt beide
auf genau diese Bewertung. Originalausschnitte können weiteren vertraulichen
Text enthalten. Für eine bereinigte Dokumentkopie gibt es den
[separaten PDF-Export](schwaerzung.md#export-einer-neuen-pdf).
