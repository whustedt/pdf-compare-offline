# Zwei PDFs vergleichen

[Dokumentation](../README.md) · [Schnellstart](../../README.md#schnellstart) · [Eine PDF schwärzen](schwaerzen.md)

Steht ein Satz nach einem Einschub auf der nächsten Seite, findet ihn der
**Inhaltsvergleich** auch dort. Möchtest du dagegen wissen, ob ein Stempel
fehlt oder eine Grafik verrutscht ist, nutze das [Seitenbild](#layout-bilder-und-stempel-vergleichen).

[Textquelle](#textquelle-wählen) · [Fundstellen](#fundstellen-prüfen) · [Originale](#originale-nebeneinander-lesen) · [Fortsetzen](#prüfung-fortsetzen) · [Berichte](#berichte-erstellen)

## Textquelle wählen

Wähle unter **Einstellungen → Textquelle** den Modus für beide Dokumente.

| Ausgangslage | Einstellung |
| --- | --- |
| Scan, unleserliche Umlaute oder fehlender Text beim Kopieren | **Bild lesen (OCR · Deutsch)** erkennt den sichtbaren Text jeder Seite. Das ist die Voreinstellung. |
| Der kopierte Text stimmt mit dem Original überein | **PDF-Text** ist schneller. Text, der nur als Bild vorliegt, kann fehlen. |
| Kopierbarer Vertrag mit eingescannten Anlagen | **Automatisch** wechselt bei leeren oder auffälligen Textschichten seitenweise zur OCR. |

**Vergleich unvollständig?** Öffne **Textquelle und Seiten prüfen**. Wähle die
betroffene Seite und kontrolliere das Seitenbild. **Seite mit OCR neu lesen**
überschreibt für diese Seite die gewählte Quelle bis zum Zurücksetzen.
Nach einem Stopp nutzt **OCR fortsetzen** die bereits gelesenen Seiten.
Bei knappem Arbeitsspeicher deaktiviere **Parallele OCR** vor dem Einlesen.

![Hinweis auf fehlenden Text auf Seite 3 von A und Seite 4 von B über der Änderungsliste](bilder/vergleich.png)

### Störende Unterschiede eingrenzen

- **Kopf- oder Fußzeilen** werden zusammen mit fortlaufenden Seitenzahlen
  automatisch gefiltert, wenn die App sie als wiederkehrenden Rand erkennt.
  Klappe die ausgeschlossenen Zeilen zur Kontrolle auf. Unter **Rand einstellen**
  verschiebst du die blauen Linien für A und B getrennt. **Übernehmen** blendet
  auf allen Seiten Zeilen aus, deren Mitte im schattierten Bereich liegt. Beim
  Ersetzen einer Datei wird nur deren Rand zurückgesetzt.
- **Getrennte Wörter** verbindet **Silbentrennung glätten**, wenn die nächste
  Zeile mit einem Kleinbuchstaben beginnt. Deaktiviere die Option zur
  Gegenprobe bei echten Bindestrichen.
- **Nach Absatz gruppieren** fasst benachbarte Änderungen zusammen.
  Schalte die Option aus, um jede Abweichung einzeln zu bewerten.

**Einstellungen wiederverwenden** bietet Vorlagen für Verträge, Scans und
ungruppierte Vergleiche. Eigene Vorlagen merken sich die Textquelle und die
Optionen für Silbentrennung, Randfilter, Gruppierung und Seitenzuordnung.
Individuelle Randwerte gehören zum Dokument. Ist der Browserspeicher
gesperrt, bleiben Vorlagen nur bis zum Schließen der Seite erhalten.

## Fundstellen prüfen

1. **Filtern & suchen** durchsucht Wortlaut, Kontext und Kommentare.
   Kombiniere bei Bedarf Änderungsart, Bewertung, Prüfhinweis und Lesezeichen.
   **Fundstellen** springt direkt zu einer Nummer.
2. Tippe auf die Seitenangabe. A zeigt den alten Wortlaut rot, B den neuen
   grün. Zahlen haben einen zusätzlichen Rahmen. Bei einer möglichen
   Verschiebung kannst du Löschung und Einfügung getrennt prüfen.
3. Wähle **Offen**, **Akzeptiert**, **Relevant**, **Unsicher** oder
   **Ignoriert**. Mit dem Stern merkst du die Stelle vor. Die App übernimmt
   Kommentare beim Verlassen des Felds oder beim Wechsel der Fundstelle.
   **Einstellungen → Eigene Bewertung hinzufügen** erlaubt bis zu 24 eigene
   Kategorien mit Farben.

![Originalseiten zu einer Zahlenänderung mit Bewertung und Kommentarfeld](bilder/details.png)

**Prüfhinweise** wie „Frist“ berücksichtigen bei Zahlen auch die umgebenden
Wörter. Bei kurzen Änderungen kann eine zweite Texterkennung am Ausschnitt
den Hinweis **OCR prüfen** auslösen. Vergleiche vor allem Zahlen, Vorzeichen,
Paragraphenzeichen und Namen mit dem Original. Beide Lesungen können sich
irren. Bei Spalten und Tabellen kann auch die Reihenfolge abweichen.

**Ignorieren** führt im Detail zur nächsten offenen Stelle. Der Fortschritt
zählt ignorierte Stellen als bearbeitet. Mit **Ignorierte anzeigen** findest
du sie wieder und kannst sie einzeln oder mit **Alle wiederherstellen**
zurückholen. Nach einer Neuberechnung bleiben nur eindeutig wiedererkannte
Stellen zugeordnet.

**Identische Änderungen** bewertet nach Bestätigung alle Treffer mit
demselben alten und neuen Wortlaut. Das betrifft auch ausgeblendete und
bereits bewertete Stellen in anderem Kontext. **Rückgängig** nimmt die
gesamte Aktion zurück.

## Originale nebeneinander lesen

Wechsle für eine einzelne Fundstelle im Detail bei Bedarf von
**Untereinander** auf **Nebeneinander**. Unter **Optionen** findest du Zoom
und **Alle offenen Änderungen**. Der linke Balken kennzeichnet die Auswahl,
Blau die Bezugszeile bei fehlendem Text. Wortmarkierungen können ungenau sein,
etwa bei ungewöhnlichen Schriften. **Zu den Fundstellen** setzt beide
Ausschnitte zurück.

Um fortlaufend zu lesen, öffne **Seiten vergleichen** aus der Liste oder
dem Detail. In der Seitenleiste springst du per Klick auf einen Eintrag
zur passenden Stelle in beiden PDFs. Die Kategorien filtern Liste und
Markierungen gemeinsam. **Alle** schließt ignorierte Stellen aus. Gestrichelte
Balken zeigen die Bezugszeile einer Einfügung oder Löschung.

![Seitenansicht mit Bewertungsfiltern, Liste und markierten Zahlungsterminen in A und B](bilder/ergebnis.png)

**Synchron scrollen** koppelt beide Ansichten. Schalte die Option zum
Ausrichten aus und dann wieder ein. Im Detailfenster blättern auch die
Seitenpfeile gemeinsam, etwa von A 4 und B 5 zu A 5 und B 6. Erreicht eine
Datei das Ende, schalte die Kopplung zum Weiterblättern in der anderen aus.

### Smartphone und Tastatur

Auf dem Smartphone zeigt **Seiten vergleichen** die Dokumente im Hochformat
untereinander, im Querformat nebeneinander. **Liste** öffnet die Kategorien,
Kommentare und die Einstellung für synchrones Scrollen. Wische bei Seitenbreite
seitwärts zur nächsten Fundstelle. Mit zwei Fingern vergrößerst du beide
Originale bis auf 200 %. Bei getrenntem Scrollen bleibt die jeweilige
Leseposition erhalten. **Einstellungen → Darstellung** folgt dem Gerät oder
wechselt für diese Sitzung auf Hell oder Dunkel. Die PDF-Farben bleiben gleich.

| Taste außerhalb eines Eingabefelds | Wirkung |
| --- | --- |
| ← oder → | Im Detail zur vorherigen oder nächsten offenen Stelle, in der Seitenansicht innerhalb der Auswahl blättern |
| I | Aktuelle Stelle im Detail ignorieren |
| Strg bzw. Cmd + Z | Bewertung, Kommentar oder Lesezeichen zurücknehmen, bis zu 50 Schritte |
| Strg bzw. Cmd + Umschalt + Z | Schritt wiederholen |
| + oder − | Im Detail zoomen |
| Esc | Ansicht schließen |

## Prüfung fortsetzen

### Dasselbe Dokumentpaar

1. Wähle **Speichern & laden → Prüfstand speichern**. Bewahre die Projektdatei
   und beide Originale auf. Die Datei enthält Einstellungen, Kommentare,
   Bewertungen und die letzte Fundstelle, aber keine Original-PDFs.
2. Öffne später dieselben Dateien in derselben Reihenfolge und wähle
   **Prüfstand laden**. Auch eine kleine Änderung an einer PDF kann das Laden
   verhindern. Bei einer Warnung kontrolliere die betroffenen Fundstellen.

**Auf diesem Gerät automatisch sichern** ist anfangs ausgeschaltet. Auf dem
eigenen Gerät kannst du die Sicherung unter **Speichern & laden** für das
geöffnete Paar aktivieren. Öffne später beide PDFs, wähle **Sicherung laden**
und aktiviere die Automatik bei Bedarf erneut. **Sicherung löschen** entfernt
die Kopie für dieses Paar. Sie enthält unverschlüsselte Textstellen und
Kommentare. Der Browser kann sie löschen oder das Speichern sperren.

### Eine neue Fassung

1. Sichere den Vergleich A/B als Prüfstand. Bei einem älteren Projekt ohne
   Übernahmedaten lade es mit den ursprünglichen PDFs und speichere es neu.
2. Öffne das unveränderte A und den neuen Entwurf als B.
3. Wähle **Speichern & laden → Bewertungen auf eine neue Fassung übertragen →
   Früheren Prüfstand wählen** und öffne die bisherige Projektdatei.
4. Überprüfe die Vorauswahl. Ein gleicher Wortlaut kann an mehreren Stellen
   vorkommen. Wähle bei Unklarheiten das passende freie Ziel oder „Auslassen“.
   **Auswahl übernehmen** überträgt Bewertungen, Lesezeichen und Kommentare.
   Geänderter Wortlaut bleibt offen.

## Berichte erstellen

Unter **Speichern & laden** findest du drei Ausgaben. Die Filter der
Arbeitsliste begrenzen den Export nicht.

| Gewünschte Ausgabe | Auswahl |
| --- | --- |
| Bericht mit markierten Originalausschnitten, Kommentaren und Prüfsummen | **PDF / Drucken** öffnen und im Druckdialog als PDF sichern |
| Druckbarer Textbericht mit Bewertungen und markiertem Wortlaut | **Bericht als HTML** |
| Textdatei ohne ignorierte Stellen | **Text ohne ignorierte Stellen** speichert `Textvergleich.txt`. Doppelte eckige Klammern markieren Änderungen. Die ursprünglichen Nummern und vorhandenen Zweitlesungen bleiben erhalten. |

PDF- und HTML-Bericht enthalten standardmäßig auch ignorierte Stellen.
**Nur „Relevant“ im PDF- und HTML-Bericht** beschränkt beide auf diese
Bewertung. Prüfe vor dem Weitergeben auch benachbarte Texte in den
Ausschnitten. Eine [geschwärzte Kopie](schwaerzen.md) erstellst du separat.

## Layout, Bilder und Stempel vergleichen

**Seitenbild** stellt die Seiten paarweise gegenüber. Das Eingabefeld zählt
Paare, A und B zeigen die tatsächlichen Seitenzahlen. Passt die Zuordnung
nach einem Einschub nicht, schalte **Seiten zuordnen** aus. Dann werden
gleiche Seitennummern verglichen. Manuell gesetzte Textränder schneiden das
Bild nicht ab.

Über die Toleranz blendest du kleine Farbabweichungen aus. **Nächste Änderung**
sucht seitenweise weiter. **PNG sichern** exportiert die gewählte Ansicht
des aktuellen Paars.

Mehr zur Technik erfährst du in den Kapiteln
[Text- und Bildvergleich](../technik/vergleich.md) und
[Prüfstände und Berichte](../technik/pruefstaende.md).
