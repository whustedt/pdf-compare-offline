# Änderungsprotokoll

## Unveröffentlicht

- Auf iPhone und iPad öffnet ein Kurzbefehl mit Pythonista eine geteilte PDF zum Schwärzen oder zwei PDFs zum Vergleich in Safari. Das optionale Startskript liegt im ZIP.

## PDF Compare Offline 2.1.0

- Die Textauswahl kann alle Vorkommen markieren und den Suchbegriff direkt in die lokale Liste aufnehmen.
- Die Bereichssuche findet wiederkehrende Logos und Briefköpfe mit einstellbarer Scan-Toleranz.
- Im Modus „Entfernen“ lassen sich einzelne oder mehrere Markierungen ohne Rückfrage entfernen und zusammen wiederherstellen.
- Die Anschriftensuche überspringt Paragraphenangaben und typische OCR-Verwechslungen.

## PDF Compare Offline 2.0.0

- Die Namenssuche lässt Anreden und Titel stehen. Telefon- und Adressregeln überspringen erkannte Datumsangaben.
- Jeder neue erfolgreich geprüfte PR-Stand erhält einen eigenen Downloadkommentar.

- Die Darstellung folgt der Geräteeinstellung. Hell und Dunkel bleiben manuell wählbar.
- PDF-Schwärzung startet mit Scrollen, Seitenhöhe und Durchsehen. Die Namenssuche bietet einen vorsichtigen und einen erweiterten Modus.
- Schwärzungsrechtecke außerhalb des sichtbaren Seitenbereichs verändern beim Export keine anderen Bildpunkte.

- Einzelne PDFs lokal schwärzen, mit Textauswahl, Bereichswerkzeug, deutscher OCR und gespeicherter Begriffsliste. Regeln markieren unter anderem Namen, Anschriften und E-Mail-Adressen zur Kontrolle.
- Fortlaufend mit zwei Fingern scrollen und zoomen oder Seiten auf Breite oder Höhe einpassen.
- Der Export wendet Markierungen einschließlich vorhandener PDF-Schwärzungsrechtecke an und erstellt auf Wunsch eine neue durchsuchbare OCR-Schicht aus den bereinigten Seitenbildern.

## PDF Compare Offline 1.4.1

- Beim Zoomen mit zwei Fingern bleiben beide PDFs an der aktuellen Leseposition. Das gilt auch beim getrennten Scrollen und in der Detailansicht.

## PDF Compare Offline 1.4.0

- Die Hintergrundseite bleibt beim Scrollen der Originale stehen. Nach dem Schließen kehrt die Liste zur vorherigen Position zurück.
- Die Oberfläche zeigt Einstellungen, Filter und Speicherfunktionen erst bei Bedarf. Gespeicherte Projekte heißen jetzt Prüfstände und bleiben kompatibel.
- Originale zeigen geänderte Wörter, soweit Positionsdaten vorliegen. Mobil stehen gemeinsamer Zoom, Wischgesten und eine speichersparende Detailansicht mit Vorladen bereit.
- Prüfhinweise, Sammelbewertungen, Lesezeichen, Fortschritt, Suche, eigene Kategorien, Profile und Dunkelmodus ergänzt. Kommentare und Bewertungen lassen sich rückgängig machen und wiederholen.
- Optional lokal sichern und frühere Bewertungen bei gleichbleibendem PDF A für eine neue Fassung übernehmen.
- Druckbarer PDF-Bericht mit Prüfsummen, Originalausschnitten und optionaler Beschränkung auf relevante Änderungen.
- Automatisierte Offline-, Layout- und Leistungstests mit Screenshots als separates PR-Artefakt.

## PDF Compare Offline 1.3.0

- Auf kleinen Bildschirmen nutzt der Seitenvergleich den ganzen Bildschirm. Fundstellenliste, Filter und Detailoptionen lassen sich einblenden.
- Beim Kommentieren wird nur noch die betroffene Fundstelle aktualisiert. Das Kommentarfeld verwendet auf Smartphones eine größere Schrift.

## PDF Compare Offline 1.2.1

- PDFs lassen sich auch bei einem Start per Base64-Daten-URL ohne Web Crypto öffnen. Die SHA-256-Dateikennungen gespeicherter Projekte bleiben kompatibel.
- Tesseract.js und OCR-Kern auf 7.0.0 sowie jsdiff auf 9.0.0 aktualisiert.
- Abhängigkeiten gruppiert und die Synchronisierung der Offline-Dateien mit dem Browsertest verbunden.

## PDF Compare Offline 1.2.0

- In „Ergebnis nebeneinander“ beide PDFs durchscrollen und bewertete Änderungen mit Kommentaren nach Kategorie anzeigen. Ignorierte Stellen bleiben unmarkiert.
- PDF.js auf 6.5.438 aktualisiert. Das Update behebt GHSA-hq66-cqwq-w95j.
- Randfilter berücksichtigen fortlaufende Seitenzahlen und gemeinsame Kopfzeilen. Fehlende Seiteninhalte werden im Ergebnis hervorgehoben.
- Fundstellen filtern, bewerten, kommentieren und per Tastatur prüfen. Projekte lokal sichern und vollständige HTML-Berichte exportieren.
- Seitenweise OCR, Hintergrundvergleich, Fortschrittsschätzung und automatische Seitenzuordnung ergänzt.
- Regressionstests, Abhängigkeitsprüfung und Wiederholung der Release-Veröffentlichung verbessert.

## PDF Compare Offline 1.1.0

- „Ignorieren“ öffnet in der Detailsicht direkt die nächste offene Fundstelle. Die letzte ignorierte Stelle bleibt zum Wiederherstellen sichtbar.
- Obere und untere Randbereiche sowie die Automatik lassen sich für PDF A und PDF B unabhängig einstellen.

## PDF Compare Offline 1.0.0

Erste öffentliche Version für den lokalen Vergleich zweier PDF-Dokumente im Browser.

- Text über Seitenumbrüche hinweg vergleichen und Änderungen nach Absatz gruppieren.
- Deutsche Texterkennung für Scans und fehlerhafte PDF-Textschichten verwenden.
- Beide Originale untereinander oder nebeneinander prüfen, auf Wunsch synchron scrollen und blättern.
- Randbereiche grafisch ausschließen, geprüfte Blöcke ignorieren oder wiederherstellen.
- Offene Änderungen als Textbericht und einzelne Seitenansichten als PNG speichern.

### Schnellstart

Unter **Assets** die Datei `pdf-compare-offline-1.0.0.zip` herunterladen, entpacken und die HTML-Datei in Chrome öffnen. Alle benötigten Komponenten sind enthalten. Die PDFs bleiben auf dem eigenen Gerät.

Bei Zahlen, Namen und Sonderzeichen die OCR-Ergebnisse am Seitenbild prüfen.
