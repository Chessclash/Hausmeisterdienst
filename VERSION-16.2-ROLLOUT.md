# Auftrag / Objekt – 16.2 (30.12.2026)

- Kontaktzeile mit E-Mail-Adresse und direkt sichtbarem E-Mail-Schreibbutton in der Objektverwaltung (Admin und Team).
- Objektbezogener Entwurfsdialog: allgemeine Nachricht, einzelne Zählerablesung oder Schadensmeldung (einschließlich neuer objektbezogener Meldungen); Empfänger und Anrede werden vorausgefüllt. Bei manuell geänderten Entwürfen wird vor einem Vorlagenwechsel nachgefragt.
- Einheitliche Standard-Signatur aus Firmendaten für neue Entwürfe, Zählerprotokolle/PDF-Übergabe und lokale Einladungsvorlagen. Unter Unternehmen > Firmendaten kann die Verwaltung optional eine individuelle Klartextsignatur speichern; leer = automatisch. Bestehende Entwürfe werden nicht nachträglich überschrieben.
- Die Oberfläche des neuen Dialogs ist auf Deutsch, Englisch und Darija verfügbar; externe Nachrichtenvorlagen bleiben auf Deutsch.
- E-Mail-Versand bleibt im lokalen Mailprogramm. Fotos und PDF-Dateien müssen beim normalen mailto-Versand separat angehängt werden; die vorhandene native PDF-Teilen-Funktion bleibt erhalten.
- Berechtigungen bleiben unverändert: Teammitglieder sehen nur freigegebene Objekte; neue Schadensmeldungen sind auf eigene Meldungen beschränkt, die Verwaltung sieht alle. Entwurfsaktionen prüfen die Objektfreigabe erneut.
- Kein Firestore-Regelupdate erforderlich: das optionale Signaturfeld liegt im vorhandenen Firmenprofil. Keine Produktionsdaten wurden im Rahmen des Rollouts geändert.

Tests: 109 automatisierte Node-Tests erfolgreich, darunter 5 neue Signatur-/Objektmail-Tests. Der zusätzliche lokale Playwright-Browser-Test ist enthalten, konnte in der aktuellen Umgebung jedoch nicht gestartet werden (Chromium-Binärdatei fehlt). Kein echter E-Mail-Versand als Test.
