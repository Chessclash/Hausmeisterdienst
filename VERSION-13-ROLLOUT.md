# Version 13 – Kalender und Zählerfoto-Erfassung

## Änderungen
- Admin-Kalender: Tag / Woche / Monat / Liste, gemeinsamer Plan für Turnus und Teamaufträge, Objekt-/Mitarbeiter-/Statusfilter, Namen statt E-Mail wo hinterlegt, flexible Termine, kompakter Objektpool mit gebündelten Leistungen, Drag-and-drop bzw. Datumsauswahl und freigegebene Mitarbeitende.
- Admin-Zählerübersicht: gemeinsame Firestore-Datensätze wie in der Mitarbeiteransicht; zuletzt bearbeitendes Mitglied pro Monatswert, sofern dokumentiert.
- PDF/E-Mail bei beiden Rollen; Mitarbeiterexport auf ein freigegebenes Objekt begrenzt. Export erst nach Synchronisierung und Übernahme aktueller Daten. Objekt-E-Mail vorausgefüllt und änderbar. Teilen über die Systemfreigabe, andernfalls PDF herunterladen; mailto bereitet eine E-Mail vor, die PDF muss manuell angehängt werden.
- Fotoerkennung für Strom-/Wasser-/weitere Zähler: Tesseract.js 7.0.0, im Gerätebrowser ausgeführt. Erste Nutzung lädt OCR-Kern und Sprachmodell aus dem CDN. Keine Bilder an einen OCR-Webdienst übertragen. Exakte Zuordnung nur innerhalb des gewählten Objekts; unklare Nummern/Werte bleiben manuell zu prüfen. Foto und Wert erst nach ausdrücklicher Bestätigung speichern. Bei neuer Nummer vorhandenen Zähler auswählen oder neuen anlegen; bei Zählerwechsel/Überschreiben Rückfrage. Manuelle Erfassung bleibt verfügbar. Englische und Darija-Beschriftungen ergänzt.
- Push-Mitteilungen bleiben zurückgestellt.

## Tests und Abnahme
- 25 lokale Tests einschließlich Kalenderdarstellung in allen Ansichten, Gruppierung/Filter, OCR-Parser und Objektfreigabe, Offline-/Chat- und Turnusregression.
- Tesseract.js 7.0.0 WASM mit einem synthetischen Zählerbild getestet: 1 LGZ00 1916 7119 und 1234.56 kWh korrekt erkannt. Reale Fotos können abweichen; keine automatische Speicherung.
- Vorhandener PDF-Generator mit Testdaten geprüft: gültiges A4-Querformat-PDF.
- Browser- und Firebase-End-to-End-Test mit echten Konten nicht durchgeführt; lokale Chromium-Binärdatei fehlt. Nach Deployment bitte einmal in Safari/iOS den OCR-Download, Kamera, Zuordnung, Speicherung, Admin-Sync sowie Teilen/E-Mail prüfen.
- Keine Firestore-Regeländerung; Version 12 bleibt kompatibel. Keine Migration und keine Änderung realer Datenbestände durch Tests.

## Referenzen
- Tesseract.js 7.0.0 (Apache-2.0), lokale Browserbibliothek/Worker mit Lizenzhinweisen: https://github.com/naptha/tesseract.js
- Erkennungsqualität hängt von Bildschärfe, Spiegelungen, Anzeige/OBIS-Register und Ziffern ab.
