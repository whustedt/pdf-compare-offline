# Dokumentation

[Download und Schnellstart](../README.md#schnellstart) · [iOS-Kurzbefehle](../README.md#start-über-ios-kurzbefehle) · [Technik](#die-technik-verstehen) · [Mitarbeiten](#am-projekt-mitarbeiten) · [Changelog](../CHANGELOG.md)

## Mit PDFs arbeiten

| Was möchtest du tun? | Anleitung |
| --- | --- |
| Abweichungen finden und im Original prüfen | [Zwei PDFs vergleichen](bedienung/vergleichen.md) |
| Die Prüfung unterbrechen oder mit einem weiteren Entwurf fortsetzen | [Prüfstand und neue Fassung](bedienung/vergleichen.md#prüfung-fortsetzen) |
| Ergebnisse weitergeben oder das Layout prüfen | [Berichte](bedienung/vergleichen.md#berichte-erstellen) · [Seitenbild](bedienung/vergleichen.md#layout-bilder-und-stempel-vergleichen) |
| Namen oder Logos entfernen und die Kopie kontrollieren | [Eine PDF schwärzen](bedienung/schwaerzen.md) |

## Die Technik verstehen

Eine Zahlungsfrist ändert sich von 12 auf 15 Tage und rutscht zugleich auf die
nächste Seite. Wie findet der Browser die Änderung? Der **Rundgang zu Version 2.1.0**
folgt dem Satz bis in den Prüfbericht. Die Links auf den Seiten führen zum
damaligen Quellcode.

[Als PDF ansehen](rundgang/architektur.pdf) · [Beispiel selbst ausprobieren](technik/entwicklung.md#das-vertragsbeispiel-nachstellen)

Zum Offline-Lesen die [HTML-Datei](rundgang/architektur.html) auf GitHub
über **Download raw file** speichern und im Browser öffnen.

[![Zwei PDFs und eine neue Zahlungsfrist. Bebilderten Rundgang öffnen.](rundgang/architektur-vorschau.png)](rundgang/architektur.pdf)

Die technischen Kapitel beziehen sich auf den Quellcode im selben Git-Stand.

| Frage | Technisches Kapitel |
| --- | --- |
| Was steckt in der HTML-Datei und wie ist das Programm gewachsen? | [Architektur und Entwicklungsgeschichte](technik/architektur.md) |
| Wie werden aus Seiten Wörter, Änderungen und Bildunterschiede? | [Einlesen und Vergleichen](technik/vergleich.md) |
| Wie finden Bewertungen ihren Weg zurück zur richtigen Textstelle? | [Ansichten, Prüfstände und Berichte](technik/pruefstaende.md) |
| Wie werden aus Markierungen bereinigte Bildpunkte und durchsuchbarer Text? | [Schwärzung und PDF-Erzeugung](technik/schwaerzung.md) |

## Am Projekt mitarbeiten

- [Anwendung bauen](technik/entwicklung.md#anwendung-bauen), [lokal testen](technik/entwicklung.md#lokale-tests) und [einen Vergleich im Debugger verfolgen](technik/entwicklung.md#einen-vergleich-im-debugger-verfolgen)
- [Downloads im Pull Request finden](technik/entwicklung.md#artefakte-im-pull-request) und [ein Release veröffentlichen](technik/entwicklung.md#veröffentlichung)
- [Sicherheitsproblem melden](../SECURITY.md) oder [Offline-Bibliotheken aktualisieren](../SECURITY.md#wartung)
- [Dokumentation pflegen](technik/entwicklung.md#dokumentation-pflegen)
