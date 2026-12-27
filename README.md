# PDF Compare Offline 2.1.0

Zwei Fassungen eines Dokuments lokal im Browser vergleichen. Der Inhaltsvergleich folgt dem Text über Seitenumbrüche hinweg. Fügt jemand auf Seite 2 einen Absatz ein, kann das Werkzeug den unveränderten Folgetext auch auf Seite 3 wiederfinden.

Die Oberfläche ist deutschsprachig. Die Anwendung besteht aus einer HTML-Datei und enthält die deutsche Texterkennung (OCR). Sie funktioniert offline, ohne Server oder Benutzerkonto.

## Schnellstart auf dem Mac

1. Unter **Releases → PDF Compare Offline 2.1.0 → Assets** das Anwendungspaket `pdf-compare-offline-2.1.0.zip` herunterladen und entpacken. Das automatisch erzeugte Quellcodearchiv enthält die Anwendung als Quelltext. Wer den Quelltext nutzt, findet die Anleitung unter [Aus dem Quellcode bauen](#aus-dem-quellcode-bauen).
2. Die entpackte Datei `pdf-compare-offline-2.1.0.html` in einer aktuellen Version von Chrome öffnen. JavaScript und WebAssembly müssen verfügbar sein.
3. Das Original auf **A** und die neue Fassung auf **B** ziehen. Der Vergleich startet automatisch.
4. Tippe auf die Seitenangabe einer Änderung, um beide Originale zu prüfen. Mit **Seiten vergleichen** blätterst du durch beide PDFs. **Filtern & suchen** grenzt die Liste ein.
5. Um später weiterzumachen, wähle **Speichern & laden → Prüfstand speichern**. Öffne beim nächsten Mal dieselben PDFs und wähle **Prüfstand laden**.

Für die Nutzung sind weder Python noch eine Installation der OCR erforderlich. Der Test für Daten-URLs läuft in Chromium und WebKit unter Linux. Das ersetzt keinen Test auf einem iPhone.

## iPhone und iPad · PDFs direkt aus „Dateien“ öffnen

**Eine PDF** öffnet den Arbeitsbereich **PDF schwärzen**. **Zwei PDFs** starten den Vergleich. Die erste von iOS übergebene Datei wird A, die zweite B. Das kann von der Reihenfolge beim Antippen abweichen. Prüfe deshalb die Dateinamen über dem Ergebnis.

### Einmalig mit Pythonista 3.4 und Kurzbefehle einrichten

1. Das ZIP mit `PDFStart.py` und `pdf-compare-offline-….html` entpacken. Beide Dateien in **denselben lokalen Ordner** in Pythonista importieren, etwa über **Teilen → Run Pythonista Script → Import File**. Nur eine passende HTML-Datei dort ablegen. Verwende beide Dateien aus demselben Paket. Die HTML-Datei aus Version 2.1.0 ohne Startskript unterstützt die Übergabe noch nicht.
2. In **Kurzbefehle** einen Kurzbefehl „PDF prüfen“ erstellen. In den Details **Im Teilen-Menü anzeigen** aktivieren und oben als erlaubte Eingabe **PDFs** wählen.
3. Die Pythonista-Aktion **Run Pythonista Script** hinzufügen und `PDFStart.py` auswählen. Die Optionen aufklappen. **Eingabedateien (Input Files)** auf **Kurzbefehleingabe** setzen und **Argumente (Arguments)** leer lassen. **Run in Pythonista** einschalten und **Auto-Return to Shortcuts** ausschalten. Eine einzige Aktion genügt. [Pythonista-Dokumentation zur Dateiübergabe](https://www.omz-software.com/pythonista/docs-3.4/py3/ios/shortcuts.html)

Jetzt in **Dateien** eine oder zwei PDFs auswählen und **Teilen → PDF prüfen** antippen. Pythonista öffnet Safari. Beim ersten Mal ggf. die iOS-Zugriffsabfragen bestätigen. Ein direkter Start von `PDFStart.py` ohne Eingaben öffnet die normale Dateiauswahl der Anwendung.

Das Skript verwendet nur `127.0.0.1:8765`. Einen früheren Server auf diesem Port vorher stoppen. Kurzbefehle übergibt temporäre Dateien. Das Skript bettet die PDFs in die einmalige lokale Antwort ein und beendet den Server nach der Übertragung. Die URL enthält weder Namen noch PDF-Daten. **Zum erneuten Öffnen wieder teilen.** Die geladene Seite kann vertrauliche Originaldaten enthalten. Die Seite selbst nicht als Webarchiv weitergeben. Bei großen PDFs können Speichergrenzen oder die Hintergrundbeschränkungen von iOS den Start unterbrechen.

### Alternative ohne Pythonista

Die entpackte HTML-Datei als Base64 ohne Zeilenumbrüche kodieren, `data:text/html;charset=utf-8;base64,` voranstellen und diese URL in Safari öffnen. Die PDFs erst in der Anwendung auswählen. Für die Projektkennungen steht eine lokale SHA-256-Bibliothek bereit, wenn Safari in diesem Kontext kein Web Crypto anbietet. PDF.js verwendet die kompatible Browserfassung mit ergänzten JavaScript-Funktionen. Bei großen PDFs können Speichergrenzen von iOS die Verarbeitung einschränken.

## Eine einzelne PDF schwärzen

**PDF schwärzen** öffnet einen eigenen Arbeitsbereich. Jede PDF startet mit **Scrollen**, **Seitenhöhe** und aktiviertem **Durchsehen**. A und B bleiben unverändert. Die deutsche **OCR** ist vorausgewählt und liest auch Text in Bildern. Bei gut kopierbaren Dokumenten ist **PDF-Text** schneller. Für die Textauswahl und die Automatik gilt jeweils die gewählte Quelle.

### Automatik und eigene Begriffe

Unter **Automatik & Liste** lassen sich sechs Suchregeln einzeln oder mit **Alle wählen** aktivieren. Sie sind anfangs ausgeschaltet. **Speichern & anwenden** markiert die Treffer auf allen Seiten und merkt sich die Auswahl für die nächste PDF.

- **Namen & Anreden** startet mit **Vorsichtig**, auch bei bisher gespeicherter Namenssuche. Anreden, Titel und Feldbezeichnungen helfen dabei, Namen zu erkennen. In „Sehr geehrter Herr Meier“ wird nur „Meier“ markiert. Wiederkehrende Namensbestandteile aus solchen Treffern werden ebenfalls markiert. **Erweitert** sucht zusätzlich nach frei stehenden Namen wie „Max Mustermann“. Solche Treffer lösen keine Suche nach einzelnen Bestandteilen auf anderen Seiten aus. Beide Modi lassen typische Grußformeln wie „Guten Morgen“, „Vielen Dank“ und Rollenbezeichnungen wie „Grundstückseigentümer“ aus. Die eigene Begriffsliste gilt unabhängig davon.
- **Anschriften** sucht nach deutschen Straßenbezeichnungen mit Hausnummer, Postfächern und Postleitzahlen mit Ort. Die Regel überspringt Paragraphenangaben wie „§ 182 BGB“ oder „§ 123 Absatz 4“, auch bei typischen OCR-Verwechslungen des Paragraphenzeichens mit einer 8.
- **E-Mail-Adressen**, **Telefonnummern**, **IBAN** und **Datumsangaben** erfassen typische Schreibweisen. Bei ausgeschalteten **Datumsangaben** bleiben erkannte Datumswerte wie „01.07.2025“ von der Telefon- und Adresssuche ausgenommen. Eigene Suchbegriffe und manuelle Markierungen gelten weiterhin.

**Die Automatik garantiert keine Anonymisierung.** Einzelne Namen, ungewöhnliche Schreibweisen, Zeilenumbrüche und OCR-Fehler können Treffer verhindern. Auch gewöhnliche deutsche Substantive können als Namen markiert werden. Ergänze bekannte Werte in der Begriffsliste, jeweils einen pro Zeile. Die Suche ignoriert Leerraum und Großschreibung, behandelt ß wie ss und markiert auch bei Teiltreffern ganze Wörter. Sie sucht innerhalb jeder Seite.

Die Liste und die Regelauswahl bleiben unverschlüsselt im lokalen Browserspeicher. Bei gesperrtem Speicher, insbesondere bei Daten-URLs unter iOS, gelten sie nur für diese Sitzung. Über **Als TXT sichern** und **Liste laden** kannst du die eigenen Begriffe dauerhaft lokal aufbewahren. Die TXT-Datei enthält Klartext. **Im neuen Tab öffnen** zeigt ihren Inhalt getrennt an. Zum Löschen die Liste leeren und erneut speichern. Browserdaten können gelöscht werden und bei lokalen HTML-Dateien vom Dateipfad abhängen.

### Prüfen und korrigieren

- Die Seiten laufen fortlaufend untereinander. Mit **Bereich** ziehst du mit einem Finger oder der Maus ein Rechteck. Zwei Finger verschieben den Ausschnitt oder zoomen um den Punkt zwischen den Fingern. Beim Aufsetzen des zweiten Fingers wird eine angefangene Auswahl abgebrochen. Die Ansicht lässt sich auf **Seitenbreite** oder **Seitenhöhe** einpassen.
- Für wiederkehrende Logos und Briefköpfe einen möglichst aussagekräftigen **Bereich** mit etwas Rand aufziehen. Er ist sofort markiert. Unten öffnet **Alle Vorkommen schwärzen** die Bildsuche für diesen Bereich. Sie vergleicht Helligkeitsmuster auf allen Seiten, auch bei verschobenen und leicht vergrößerten oder verkleinerten Vorlagen. **Mittel** ist voreingestellt. **Niedrig** schränkt die Suche ein, **Hoch** lässt mehr Abweichungen zu. Stark gedrehte, sehr kleine oder gleichförmige Vorlagen können übersehen werden. Prüfe auch die Ränder der Treffer. Mit **↶** kannst du alle zusätzlichen Treffer zusammen zurücknehmen und mit anderer Toleranz suchen.
- Unter **Text** ein Wort antippen oder über mehrere Wörter ziehen. **Nur hier schwärzen** markiert die Auswahl. **Alle Vorkommen schwärzen** sucht auf allen Seiten. **Alle Vorkommen schwärzen und in Begriffsliste aufnehmen** speichert den Suchbegriff zusätzlich für künftige PDFs. Bereits vorhandene Begriffe werden übersprungen. **↶** nimmt die Markierungen zurück, der Listeneintrag bleibt bestehen.
- Unter **Scrollen** mit einem Finger verschieben oder eine Markierung zum Entfernen mit Rückfrage antippen. Im Modus **Entfernen** genügt ein einzelner Klick oder Fingertipp ohne Rückfrage. Ziehe einen Rahmen, um mehrere Markierungen auf einer Seite zu entfernen. Alle Markierungen mit Mittelpunkt im Rahmen werden vor dem Loslassen hervorgehoben.
- **↶** macht den letzten manuellen Schritt rückgängig, auch das gemeinsame Entfernen. **Speichern & anwenden** im Dialog **Automatik & Liste** berechnet die automatischen Markierungen neu und setzt den Rückgängig-Verlauf zurück.
- **Durchsehen** zeigt die Markierungen durchscheinend an. Prüfe jede Seite, besonders bei Sonderzeichen, Spalten, ungewöhnlicher oder vertikaler Schrift und OCR. Wortgrenzen in PDF-Text werden anhand von Schriftmaßen geschätzt. Im Zweifel einen größeren Bereich markieren.

### Durchsuchbare Kopie für Textsuche und KI

**Exportieren … → PDF erstellen** erzeugt die Kopie auf dem Gerät. Mit **Im neuen Tab öffnen** lässt sich das Ergebnis getrennt prüfen. **PDF sichern** lädt `Geschwaerzt.pdf` herunter. Das Original bleibt unverändert.

PDF 1.7 definiert mit `/Redact` eine Annotation für die *vorgesehene* Schwärzung. Erst das Anwenden entfernt die Inhalte. Die Anwendung übernimmt die von PDF.js gemeldeten Schwärzungsrechtecke als Markierungen. Bei mehreren Teilflächen kann das gesamte umschließende Rechteck größer ausfallen. Andere Annotationen und Formularfelder fehlen bereits in der Vorschau. Dadurch kann zuvor verdeckter Text wieder sichtbar werden.

Der Export rendert die sichtbaren Seiten mit bis zu 216 dpi, sechs Millionen Pixeln und 5.000 Pixeln pro Kante. Er überschreibt die markierten Bildpunkte vor der verlustfreien Komprimierung. Originalobjekte, Text- und OCR-Schichten, Vektoren, Ebenen, Links, Metadaten, Kommentare, Anhänge, Formulare, Skripte und frühere Fassungen werden nicht übernommen. Signaturen und Passwortschutz entfallen. Große Bilddateien können die Speichergrenzen des Geräts erreichen.

Standardmäßig liest eine neue lokale OCR ausschließlich die **bereits bereinigten** Bilder. Die markierten Bereiche sind in der PDF schwarz und im Eingabebild der OCR weiß. So kann die OCR benachbarte Wörter besser erkennen. Sie schreibt die erkannten Wörter als unsichtbare, durchsuchbare Textebene und lässt Wörter mit Überschneidungen zu Markierungen aus. Damit können auch Dienste Text auslesen, die reine Seitenbilder nicht verarbeiten. Lesefehler, fehlende Wörter und eine abweichende Lesereihenfolge sind möglich. Ohne **Durchsuchbare Kopie** erhältst du reine Seitenbilder. Vor einem Upload sowohl das sichtbare Ergebnis als auch den extrahierten Text auf vertrauliche Angaben und indirekte Identifikatoren prüfen. Die Anwendung lädt selbst nichts hoch.

## Textquelle auswählen

Unter **Einstellungen** findest du Textquelle, Randbereiche und Gruppierung. Für den ersten Vergleich kannst du die Vorgaben beibehalten.

| Modus | Einsatz |
| --- | --- |
| **Bild lesen (OCR · Deutsch)** | Voreinstellung für Scans und fehlerhafte PDF-Zeichencodierungen. Liest das sichtbare Seitenbild beider Dokumente. |
| **PDF-Text** | Schnellster Weg bei zuverlässig kopierbarem Text. Bildinhalte ohne Textschicht fehlen. |
| **Automatisch** | Prüft die Textschicht auf leere Seiten und auffällige Zeichen. Nur verdächtige oder leere Seiten werden per OCR gelesen. |

Wenn Umlaute oder ganze Wörter beim Kopieren unleserlich sind, **Bild lesen** verwenden. Bei vielen vermeintlichen Abweichungen in einem sauber kopierbaren Dokument lohnt eine Gegenprobe mit **PDF-Text**.

## Änderungen prüfen

- **Nach Absatz gruppieren** bündelt benachbarte Änderungen innerhalb erkannter Absätze. Rot zeigt den Wortlaut in A, Grün den in B. Gemeinsame Passagen bleiben unmarkiert. Ohne Gruppierung erscheinen einzelne Abweichungen separat.
- **Rand einstellen** öffnet eine Seitenvorschau. Für PDF A und B getrennt die blauen Linien verschieben oder die Automatik wählen. **Übernehmen** speichert beide Einstellungen für den laufenden Vergleich. Beim Ersetzen einer PDF wird nur deren Rand zurückgesetzt. Bei manuellen Grenzen entfallen Zeilen mit ihrer Mitte im schattierten Bereich auf allen Seiten der jeweiligen PDF. Die Automatik erkennt zur Blattnummer passende fortlaufende Seitenzahlen und häufige Randzeilen, die in beiden PDFs gleich oft vorkommen. Ausgeschlossene Zeilen kannst du aufklappen. Bei abweichenden Inhalten erscheint ein Hinweis.
- **Silbentrennung glätten** verbindet getrennte Wörter am Zeilenende vor einem Kleinbuchstaben. Bei echten Bindestrichen zur Kontrolle deaktivieren.
- **Originalseiten** öffnen sich standardmäßig untereinander. Die Ansicht kann auf **Nebeneinander** wechseln. Jede Seite lässt sich einzeln scrollen und umblättern. **Zu den Fundstellen** setzt beide Ausschnitte zurück. Escape oder ein Klick außerhalb schließt das Fenster.
- **Synchron scrollen** ist anfangs ausgeschaltet. Zuerst beide Ausschnitte wie gewünscht ausrichten, dann die Option einschalten. Das Scrollen in A oder B bewegt die andere Seite mit, auch horizontal bei Vergrößerung. Die Kopplung gilt in beiden Anordnungen. Die Pfeile beider PDFs blättern gemeinsam vor oder zurück. Der Abstand der Seitenzahlen bleibt erhalten, etwa von A 4 und B 5 zu A 5 und B 6. Sobald eine PDF die erste oder letzte Seite erreicht, ist die betreffende Richtung für beide gesperrt. Zum getrennten Blättern die Option ausschalten. **Zu den Fundstellen** richtet beide Ansichten neu aus.
- **Alle offenen Änderungen** zeigt zusätzlich die anderen offenen Fundstellen auf den beiden angezeigten Seiten. Der Balken links kennzeichnet den ausgewählten Block. Blau markiert die Bezugszeile, wenn in einer Fassung Text fehlt.
- **Ignorieren** funktioniert in der Liste und direkt im Detailfenster. Das Detailfenster wechselt automatisch zur nächsten offenen Fundstelle. Ist keine mehr offen, bleibt die zuletzt ignorierte Stelle sichtbar. **Wiederherstellen** macht die Entscheidung rückgängig. **Nächster offener Block** überspringt ignorierte Stellen und beginnt nach dem letzten Block wieder am Anfang.
- **Ignorierte anzeigen** blendet zurückgestellte Blöcke in der Liste ein. **Alle wiederherstellen** setzt die Auswahl zurück. Beim Laden neuer Dateien oder Neuladen der HTML-Datei geht sie verloren. Nach Filteränderungen bleiben nur eindeutig wiedererkannte Blöcke ignoriert.
- **Speichern & laden → Text ohne ignorierte Stellen** schreibt alle nicht ignorierten Änderungen nach `Textvergleich.txt`. Doppelte eckige Klammern markieren abweichenden Wortlaut. Die ursprünglichen Blocknummern bleiben erhalten. Bereits abgeschlossene Zweitlesungen sind enthalten.

### Prüfhinweise und Sammelaktionen

- Beträge, Fristen, Datumsangaben, Prozentwerte, Negationen und Verpflichtungen erhalten regelbasierte Prüfhinweise. Die App berücksichtigt bei Zahlen auch benachbarte Wörter. Die Hinweise können fehlen oder falsch zugeordnet sein. Die Bewertung triffst du selbst.
- Suche in Wortlaut, angezeigtem Kontext und Kommentaren. Mit dem Stern im Detailfenster markierst du eine Stelle zum Wiedervorlegen. Die Filter lassen sich kombinieren. Der Fortschritt zählt alle Stellen, deren Bewertung nicht mehr „Offen“ ist, einschließlich ignorierter Stellen.
- Gleiche geänderte Textfolgen in beiden Fassungen lassen sich im Detailfenster gemeinsam bewerten. Der umgebende Absatz kann unterschiedlich sein. Die Aktion gilt auch für ausgeblendete Treffer und überschreibt nach Bestätigung frühere Bewertungen. Mit **Rückgängig** setzt du den gesamten Schritt zurück.
- **Einstellungen → Einstellungen wiederverwenden** enthält Voreinstellungen für Verträge, Scans und ungruppierte Vergleiche. Eigene Vorlagen merken sich die Textquelle und die Optionen für Silbentrennung, Randfilter, Gruppierung und Seitenzuordnung. Individuelle Randwerte bleiben beim Dokument. Vorlagen bleiben lokal im Browser oder bei gesperrtem Speicher bis zum Schließen der Seite. Unter **Einstellungen → Eigene Bewertung hinzufügen** kannst du bis zu 24 Kategorien mit Farben anlegen.
- **Einstellungen → Darstellung** folgt automatisch dem Hell- oder Dunkelmodus des Geräts, auch bei einem Wechsel während der Nutzung. Für die laufende Sitzung kannst du **Hell** oder **Dunkel** fest auswählen. Die PDF-Seiten behalten ihre Originalfarben.

### Prüfen und fortsetzen

1. **Textquelle und Seiten prüfen** zeigt für jede Seite die verwendete Methode. Bei einem unvollständigen Vergleich die betroffenen Seiten im Seitenbild öffnen oder mit **Seite mit OCR neu lesen** erneut prüfen. Eine manuelle OCR-Auswahl bleibt bis zum Zurücksetzen bestehen. Nach einem Stopp kannst du mit **OCR fortsetzen** an den bereits gelesenen Seiten anknüpfen.
2. Nach Art und Bewertung filtern oder in **Fundstellen** direkt zur gewünschten Nummer springen. Zahlenänderungen haben einen zusätzlichen Rahmen. Eindeutig zusammenpassende Einfügungen und Löschungen mit mindestens zwölf Zeichen werden als mögliche Verschiebung verknüpft. Beide Enden bleiben separat prüfbar.
3. Im Detail **Offen**, **Akzeptiert**, **Relevant**, **Unsicher** oder **Ignoriert** wählen und einen Kommentar erfassen. Nur offene Stellen zählen für die Vor- und Zurücknavigation. Außerhalb von Eingabefeldern funktionieren ← und →, **I** zum Ignorieren, **Strg/Cmd + Z** für die letzten 50 Bewertungen, Kommentare und Lesezeichen sowie **Strg/Cmd + Umschalt + Z** zum Wiederholen, **+** und **−** zum Zoomen sowie **Esc** zum Schließen.
4. **Prüfstand speichern** speichert Einstellungen, Kommentare, Bewertungen und die letzte Fundstelle lokal. Zum Fortsetzen dieselben Originale in derselben Reihenfolge öffnen und **Prüfstand laden** wählen. SHA-256-Prüfsummen identifizieren die Dateien. Die Zuordnung von Bewertungen hängt auch vom erkannten Wortlaut und dessen Position ab.
5. **Bericht als HTML** enthält alle Fundstellen einschließlich ignorierter Blöcke und lässt sich im Browser drucken. **Projektdateien und Berichte enthalten unter Umständen vertrauliche Textauszüge.** Die Projektdatei enthält keine Original-PDFs.

Die automatische Sicherung unter **Speichern & laden → Auf diesem Gerät automatisch sichern** ist standardmäßig aus. Nach dem Öffnen beider Dateien kannst du sie für das PDF-Paar aktivieren. Änderungen an Bewertungen, Lesezeichen und übernommenen Kommentaren werden nach kurzer Pause im Browser gesichert. Nach erneutem Öffnen beider PDFs **Sicherung laden** wählen. Nach dem Laden die Automatik bei Bedarf erneut einschalten. **Sicherung löschen** entfernt die lokale Kopie für dieses Paar. Sie enthält unverschlüsselte Textstellen und Kommentare. Der Browser kann Speicher sperren oder löschen. Bei einer Base64-Daten-URL über iOS-Kurzbefehle verwende **Prüfstand speichern**.

**Neue Fassung** · Speichere zuerst den Vergleich A/B mit **Prüfstand speichern**. Bei älteren Projektdateien einmal beide ursprünglichen PDFs und das Projekt laden und erneut sichern. Öffne anschließend A und die neue Fassung C. Unter **Speichern & laden → Bewertungen auf eine neue Fassung übertragen** wählst du die A/B-Projektdatei. Die Prüfsumme von A muss übereinstimmen. Zur Auswahl stehen nur gleiche Änderungen mit freiem Ziel. Die App wählt eindeutige Treffer mit gleichem Textumfeld vor. Prüfe die Zuordnung und wähle für unklare Fälle einzeln das Ziel oder „Auslassen“. Erst **Auswahl übernehmen** überträgt Bewertungen, Lesezeichen und Kommentare. Geänderte Wortlaute bleiben offen.

**Speichern & laden → PDF / Drucken** erstellt eine Vorschau mit Datum, Dateinamen, SHA-256-Prüfsummen, Zählung nach Kategorie, Kommentaren, Alt- und Neutext und markierten Originalausschnitten. Wähle im Druckdialog die PDF-Ausgabe. **Nur „Relevant“ im PDF- und HTML-Bericht** beschränkt PDF- und HTML-Bericht auf diese Kategorie. Prüfe vor dem Weitergeben auch benachbarte Textstellen in den Ausschnitten.

![Ergebnis mit unvollständig gelesenen Seiten und Zahlenänderungen](docs/vergleich.png)
![Bewertung und Kommentar im Detail](docs/details.png)

### Seiten vergleichen

Auf dem Smartphone kannst du bei Seitenbreite horizontal zur nächsten oder vorherigen Fundstelle wischen. Mit zwei Fingern vergrößerst du beide Originale gemeinsam bis 200 %. Die Stelle zwischen den Fingern bleibt beim Zoomen im Blick. Wenn du getrennt scrollst, behält jedes PDF seine eigene Leseposition. In der Detailansicht lädt die App die nächste offene Seite vor und begrenzt die Renderauflösung auf kleinen Bildschirmen. Markierungen nutzen bei OCR die erkannten Wortgrenzen. Bei PDF-Text wird die Position innerhalb eines Textabschnitts aus Zeichenbreiten geschätzt. Bei ungewöhnlichen Schriftarten kann die Markierung abweichen. Fehlen Koordinaten, bleibt soweit möglich die Zeilenmarkierung.

Auf dem Smartphone stehen die PDFs im Hochformat untereinander und im Querformat nebeneinander. Über **Liste** öffnest du die Kategorien, Kommentare und die Einstellung für synchrones Scrollen. Tippe auf eine Fundstelle, um direkt zu beiden Seiten zurückzukehren. Mit den Pfeilen wechselst du auch bei geschlossener Liste zwischen den Treffern.

In der Detailansicht findest du Zoom, Anordnung und weitere Funktionen unter **Optionen**. Die App übernimmt Kommentare beim Verlassen des Felds oder beim Wechsel der Fundstelle. Mit **Prüfstand speichern** speicherst du sie in der Projektdatei.

Öffne **Seiten vergleichen** in der Liste oder direkt in der Detailansicht. Die beiden PDFs lassen sich über Seiten hinweg synchron durchscrollen. Zum getrennten Ausrichten **Synchron scrollen** ausschalten und danach wieder einschalten.

- **Alle** zeigt alle nicht ignorierten Änderungen. Die Schaltflächen **Relevant**, **Akzeptiert**, **Unsicher** und **Offen** zeigen die jeweilige Anzahl und filtern Liste und Markierungen gemeinsam. Ignorierte Stellen bleiben auch dann ausgeblendet, wenn sie in der Arbeitsliste eingeblendet sind. Der Originaltext bleibt sichtbar.
- Die Seitenleiste zeigt Seitenzahlen, geänderten Wortlaut und Kommentare. Ein Klick auf eine Fundstelle oder eine farbige Markierung richtet beide Originale auf die Änderung aus. Mit ← und → springst du innerhalb der Auswahl weiter. Gestrichelte Balken markieren die Bezugszeile bei fehlendem Text.
- Aus der Detailansicht öffnet sich die Übersicht an der ausgewählten Fundstelle. Aus der Liste übernimmt sie den Bewertungsfilter, sofern dieser keine ignorierten Stellen anfordert. Mit **Esc** kehrst du zur Prüfung zurück.

![Ergebnis mit Kategorien, Kommentaren und beiden Originalen](docs/ergebnis.png)

### OCR-Fehlalarme

Bei passenden Einzelwörtern und kurzen Änderungen innerhalb einer Zeile zeigt die Anwendung beim Scrollen Originalausschnitte und liest diese erneut. Bei identischen Ausschnitten oder übereinstimmenden Zweitlesungen kann **OCR prüfen** erscheinen. Solche Blöcke bleiben bis zur manuellen Entscheidung sichtbar.

Besonders Zahlen, Vorzeichen, §-Zeichen und Namen am Original prüfen. Auch zwei übereinstimmende OCR-Lesungen können falsch sein. Die Erkennung von Absätzen, Tabellen und mehrspaltigem Text ist heuristisch. Der Vergleich erkennt Unterschiede im ausgelesenen Wortlaut und bewertet keine rechtliche Bedeutung.

## Seitenbild und Export

**Seitenbild** ordnet Seiten anhand eindeutiger identischer Textpassagen ganzer Seiten außerhalb der Ränder zu. Dazwischen werden Seiten der Reihe nach gepaart. Die Nummer im Eingabefeld zählt Paare. A und B zeigen die tatsächlichen Seiten an. Bei unklarer Zuordnung **Seiten zuordnen** deaktivieren, um physische Seitennummern direkt zu vergleichen. Die Toleranz steuert, welche Farbabweichungen ignoriert werden. **Nächste Änderung** sucht seitenweise, **PNG sichern** exportiert die gewählte Ansicht einer Seite. Diese Ansicht eignet sich für Layout, Bilder und Stempel. Nach eingefügten Absätzen ist der Inhaltsvergleich meist hilfreicher. Manuelle Textränder wirken nur im Inhaltsvergleich.

## Leistung und Datenschutz

**Parallele OCR** ist standardmäßig aktiviert. Wenn beide PDFs ungelesene Seiten haben, verwendet die Anwendung bis zu zwei OCR-Worker, je einen pro Dokument. Die Seiten jedes Dokuments werden der Reihe nach verarbeitet. Bei weniger als vier gemeldeten logischen Prozessoren oder einem gemeldeten Gerätespeicher unter 4 GB liest sie seriell. Meldet der Browser keinen Speicherwert, entscheidet die Prozessorzahl. Bei einem gemeldeten Worker-Fehler versucht sie ausstehende Seiten einzeln erneut.

Beide Wege nutzen dasselbe deutsche Sprachmodell, dieselbe Seitensegmentierung und dieselbe Renderauflösung von bis zu 216 dpi, begrenzt auf etwa sechs Millionen Pixel und 5.000 Pixel pro Kante. Die Parallelisierung benötigt mehr Arbeitsspeicher. Bei hoher Last den Haken vor dem Einlesen entfernen. Bereits gelesene Seiten bleiben für weitere Vergleiche im Arbeitsspeicher. Ein Wechsel zu reinem PDF-Text verwirft nicht benötigte OCR-Daten und umgekehrt. Der Wortvergleich läuft in einem separaten Worker. Für einen Zeitvergleich die Anwendung vor jedem Durchlauf neu laden.

Die Anwendung lädt keine PDF-Dateien hoch. PDF.js, OCR, Sprachdaten und die Vergleichsbibliothek sind eingebettet. Ergebnisse und Originalausschnitte können vertrauliche Daten enthalten. Vor einer Veröffentlichung des Repositorys nur die Projektdateien übernehmen. Die Tests erzeugen ihre eigenen Beispieldokumente.

## Aus dem Quellcode bauen

Im Stammverzeichnis mit Python 3.10 oder neuer ausführen. Für den Build genügt die Python-Standardbibliothek.

```sh
python3 build.py
```

Der Build erzeugt `dist/pdf-compare-offline-2.1.0.html` und `dist/pdf-compare-offline-2.1.0.zip`. Das ZIP enthält die eigenständig nutzbare HTML-Datei und das optionale Pythonista-Skript `PDFStart.py`.

| Pfad | Inhalt |
| --- | --- |
| `VERSION` | Versionsnummer für den Build, das Browserfenster und den Textbericht |
| `src/index.html` | HTML-Vorlage, Bedienoberfläche und CSS |
| `PDFStart.py`, `src/ios.js` | Übergabe aus iOS-Kurzbefehlen an Safari |
| `src/app.js` | Dateizugriff, Ergebnisliste, Filter, Textbericht |
| `src/compare.js`, `src/pipeline.js` | Textextraktion, Randprüfung, Vergleich und Seitenzuordnung |
| `src/ocr.js` | OCR, Fortschritt und Zweitlesung |
| `src/viewer.js`, `src/visual.js` | Detailansicht und Bildvergleich |
| `src/results.js` | Scrollbare Originale und Fundstellen nach Bewertung |
| `src/review.js`, `src/workspace.js` | Prüfhinweise, Filter, Kategorien, lokale Sicherung und Versionswechsel |
| `src/gestures.js`, `src/print.js` | Touch-Bedienung, Vorladen und PDF-Druckvorschau |
| `src/redact*.js` | Schwärzungswerkzeuge, Gesten, Suchregeln und bereinigter PDF-Export mit optionaler OCR |
| `src/projects.js` | Bewertungen, Navigation, Projekte und HTML-Bericht |
| `vendor/` | Lokale Browserbibliotheken, Schriftarten und Sprachdaten |
| `tests/check.py` | Offline-Browsertest mit temporären PDFs |
| `THIRD_PARTY_NOTICES.txt` | Hinweise und Lizenztexte der eingebundenen Komponenten |

Änderungen in `src/` vornehmen und anschließend neu bauen. Die HTML-Vorlage enthält Platzhalter und ist erst nach dem Build ausführbar.

## Test und Laufzeitvergleich

Für die Entwicklungsprüfungen mit Node.js 22 oder neuer `npm ci --ignore-scripts`, `npm run lint`, `node tests/comparison.mjs`, `node tests/redaction_patterns.mjs`, `node tests/redaction_pixels.mjs`, `python tests/preview_link.py` (mit Bash und jq), `python tests/vendor_check.py` und `python tests/release_check.py` ausführen. Die HTML-Datei bleibt ohne npm baubar. Weitere Hinweise zu Abhängigkeiten stehen in [SECURITY.md](SECURITY.md).

Die Browsertests prüfen auch Änderungen in Spalten, Zahlen und Verneinungen, manuelle Randfilter, leere Seiten, geschützte und beschädigte PDFs, Bewertung und Projektimport, Seitenzuordnung sowie OCR-Abbruch und Fortsetzung.

Für die einmalige Einrichtung der Testumgebung wird Internetzugang benötigt. Im Projektordner ausführen.

```sh
python3 -m venv .venv
source .venv/bin/activate
python -m pip install -r tests/requirements.txt
python -m playwright install chromium webkit
python build.py
python tests/ios.py
python tests/check.py
python tests/review.py
python tests/redaction.py
```

`tests/redaction.py` prüft unter anderem die lokale Liste, Suchregeln, Mehrfingergesten, PDF-Schwärzungsannotationen, OCR und gedrehte Seiten. Der Test untersucht die PDF-Objekte und die dekomprimierten Bildpunkte der heruntergeladenen Kopie.

Optional kann die Umgebungsvariable `CHROMIUM` auf eine vorhandene Chromium-Programmdatei zeigen. Der Test erzeugt zwei vierseitige PDFs mit acht Abweichungen. Er prüft die Detailansicht, das synchronisierte Scrollen und Blättern, das Ignorieren und Wiederherstellen, den Bericht und die Übereinstimmung von OCR-Texten, Positionen und Änderungsbereichen. Die Browserläufe erfolgen offline. Bei zu wenigen Ressourcen meldet der Test, wenn die serielle Verarbeitung zum Einsatz kam.

Beispiel aus einem Chromium-Test unter Linux mit diesem Datensatz. Seriell dauerte der Vergleich 7,15 Sekunden, parallel 4,47 Sekunden. Die erfassten Ergebnisse waren identisch. Die Laufzeit hängt von Hardware, Browser und Seiteninhalt ab.

## Pull Requests testen

Der Workflow speichert zusätzlich Screenshots synthetischer Testdokumente und Laufzeit- und Speichermesswerte in einem separaten ZIP. Der Chromium-Test vergleicht zwei Tabellen-PDFs mit je 80 Seiten und prüft das Zeitlimit von 90 Sekunden und den gemeldeten JavaScript-Heap unter 512 MiB. Dieser Wert erfasst nur einen Teil des Browser-Speicherverbrauchs.

Nach erfolgreichen Tests erscheint bei Pull Requests aus diesem Repository ein Kommentar mit dem Download für den geprüften Commit. Bei GitHub anmelden, ZIP entpacken und die HTML-Datei öffnen. Für jeden neuen, erfolgreich geprüften PR-Stand erscheint ein eigener Kommentar. Ein erneuter Lauf für denselben Commit aktualisiert dessen Kommentar. Überholte Läufe überspringen das Kommentieren. Prüfe bei weiteren Änderungen die angegebene Commit-ID.

Auch bei Forks und Dependabot liegt das ZIP unter **Checks → test → Summary → Artifacts**. Dort erscheint aus Berechtigungsgründen kein automatischer PR-Kommentar. Die Testpakete bleiben 14 Tage verfügbar.

## GitHub Actions und Releases

1. Unter **Actions → Release → Run workflow** den Branch `main` wählen.
2. Die gewünschte höhere Version im Format `X.Y.Z` ohne `v` eintragen und starten.

Der Workflow aktualisiert `VERSION`, README und Changelog. Als Release-Text dient der optionale Abschnitt `## Unveröffentlicht` über der letzten Version in `CHANGELOG.md`. Fehlt er, verwendet der Workflow die Commit-Titel seit dem letzten Versions-Tag ohne Merge-Commits.

Nach erfolgreichen Paket- und Browsertests schreibt der Workflow den Versionscommit auf `main` und setzt gleichzeitig den Tag. Anschließend veröffentlicht er das geprüfte ZIP mit SHA-256-Prüfsumme. Dafür benötigt GitHub Actions Schreibzugriff auf `main` und Tags. Falls sich `main` während der Tests geändert hat, den Workflow vom neuen Stand aus starten.

Pull Requests und Pushes auf `main` veröffentlichen kein Release. Manuell gepushte Versions-Tags lösen weiterhin eine Veröffentlichung aus, wenn die Version im getaggten Commit bereits zum Tag passt.

Ein lokaler Probelauf in der eingerichteten Testumgebung verwendet folgende Befehle.

```sh
GITHUB_REF="refs/tags/v$(cat VERSION)" python tests/package_check.py
CHECK_PARALLEL=1 python tests/check.py
python tests/review.py
python tests/redaction.py
```

Die Anwendung selbst bleibt offline. Das Einrichten des Testsystems und das Veröffentlichen auf GitHub benötigen eine Netzwerkverbindung.

## Komponenten

- [PDF.js](https://github.com/mozilla/pdf.js) 6.5.438 für PDF-Seiten und Text
- [Tesseract.js](https://github.com/naptha/tesseract.js) 7.0.0 und [Tesseract.js Core](https://github.com/naptha/tesseract.js-core) 7.0.0 für die OCR
- [Deutsche Sprachdaten](https://github.com/naptha/tessdata) aus `@tesseract.js-data/deu` 1.0.0, Variante `4.0.0_best_int`
- [js-sha256](https://github.com/emn178/js-sha256) 0.11.1 für Projektdateien ohne Web Crypto
- [jsdiff](https://github.com/kpdecker/jsdiff) 9.0.0 für den Wortvergleich

Die Lizenzhinweise der Drittkomponenten stehen in [THIRD_PARTY_NOTICES.txt](THIRD_PARTY_NOTICES.txt) und in der Hilfe der Anwendung. Eine Projektlizenz kann im Stammverzeichnis als `LICENSE` hinterlegt werden. Beim nächsten Aufruf von `python3 build.py` wird sie zusätzlich in die HTML-Datei eingebettet. Die Lizenztexte für die Drittkomponenten bleiben separat erhalten.
