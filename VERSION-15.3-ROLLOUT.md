# Version 15.3 – 29.12.2026

## Änderungen
- Mitarbeiter: kompakte Tag-/Woche-Umschaltung, sieben antippbare Wochentage mit Einsatzanzahl, ausgewählter Tag und Fortschritt direkt darunter. Noch einzuplanende Leistungen nach Objekt zusammengefasst und zunächst eingeklappt.
- Objekte direkt am ausgewählten Tag suchen und einplanen; fällige Turnusleistungen und flexible Teamaufträge haben Vorrang. Zusätzlich reguläre Objektbesuche ohne Abrechnungsfreigabe dokumentieren. Kalendernotiz und abrechenbarer Zusatzeinsatz bleiben getrennte Aktionen.
- Reihenfolge der Einsätze per Pfeiltasten ändern; Speicherung pro Mitarbeiter und Tag, Anzeige im Administratorkalender. Bestehende Festtermine bleiben gegen unzulässige Verschiebung geschützt.
- Admin: Kalender vor Planungsvorrat, kompakte Tagesleiste, Filter einklappbar, Mitarbeitende mit Namen, Objekt-Suche, ausgewählter Tag auf schmalen Geräten. Wochenplanung auf der Startseite weiter oben. Bestehende Ansichten Tag/Woche/Monat/Liste bleiben verfügbar.
- Neue Mitarbeitertexte auf Deutsch, Englisch und Darija. Bestehende Daten, Zähler, Meldungen, Chat, Zusatzabrechnung und Offline-Workflow bleiben erhalten.

## Bereitstellung
Die gesamte Datei `firestore.rules` dieser Version im vorhandenen Firebase-Projekt hausmeisterdienst-1965 unter Firestore > Regeln veröffentlichen (nicht an bestehende Regeln anhängen). Neue reguläre Objektbesuche und Reihenfolge sind erst nach erfolgreicher Veröffentlichung der Rules und erneuter Anmeldung/Neuladen aktiv. Der alte Funktionsumfang bleibt ohne die neuen Rules verfügbar. Keine Migration oder Datenlöschung notwendig. 
Die neuen Rules begrenzen Objektbesuche auf eigene zugewiesene Objekte und die Tagesreihenfolge auf die eigene Identität; die Reihenfolge referenziert nur IDs und gewährt keinen zusätzlichen Objektzugriff. Kein neuer Rechnungsstatus für normale Objektbesuche.

## Tests und Abnahme
`node --test tests/*.test.cjs`: 58 Tests bestanden, inkl. Tagesauswahl, Turnusbündelung, Berechtigungsprüfung, Reihenfolge, Administratoranzeige, alter Rules-Stand, Login, Offline und Zähler-OCR. Rules statisch geprüft; keine Firebase-Emulator-Ausführung und keine Live-Schreibtests gegen Betriebsdaten. 
Nach Veröffentlichung in Firebase mit einem Mitarbeiter-Testkonto zwei zugewiesene Objekte an einem Tag einplanen und per Pfeiltasten umordnen; in einem Admin-Konto denselben Tag kontrollieren, inklusive Notiz/Zusatzeinsatz. Sichtprüfung auf einem realen Smartphone und Tablet durchführen. Ein regulärer Besuch wird bei gleichzeitigem erstmaligen Anlegen auf zwei Geräten nicht serverseitig auf Eindeutigkeit pro Tag geprüft; im normalen UI wird eine bereits sichtbare Einplanung blockiert.
