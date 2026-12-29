# Version 15.5 – Kalender, Objekt und Zählerstände
29.12.2026

- In Admin- und Mitarbeitenden-Kalendern: direkter Zählerstände-Button auf dem geplanten Objekt (auch erledigte Einsätze). Auswahl übernimmt Objekt und Monat des Einsatzes. PDF-/E-Mail-Protokoll sowie Foto- und manuelle Erfassung bleiben verfügbar.
- Admin: Rückkehr zum ursprünglichen Kalender/Startseite mit Tag, Ansicht, Filtern und Scrollposition; Mitarbeiter: Dialog schließen, Tagesplanung bleibt gewählt.
- Mitarbeitenden-Zähleransicht: korrekte Objekt-/Monatsparameter für PDF/E-Mail, gut lesbare fixe Zähler-Spalte, aktueller Monat hervorgehoben, beschriftete Ablesefelder, Zurück aus Eingabe/Fotokontrolle.
- Schreibfreigabe und Objektfreigabe bleiben getrennt. Leseberechtigte können Protokolle erstellen, aber keine Ablesungen ändern; Prüfungen auch beim Speichern.
- Admin-Kalender: direkt sichtbare Mitarbeitenden-Auswahl; weitere Filter separat. Objektauswahl fasst zusätzliche offene Turnustermine zusammen, ohne diese zu verwerfen. Ein gewählter Tag ist im Einplanungsformular vorausgewählt, passende Mitarbeiterfilter-Zuordnung ebenfalls.
- Keine Änderung an Firestore-Regeln, Datenmodell oder bestehenden Unternehmensdaten.

Prüfung: 70 automatisierte Node-Tests erfolgreich, darunter gezielte Routing-, Exportparameter- und Berechtigungsprüfungen. Zusätzlicher Playwright-Integrationstest mit fiktiven Daten im Repository; lokal nicht ausführbar, da kein Chromium-Binary installiert ist. Echte Kamera, PDF-Weitergabe an Mail-App und Synchronisierung mit einem realen Mitarbeiterkonto müssen weiterhin am Gerät geprüft werden.
