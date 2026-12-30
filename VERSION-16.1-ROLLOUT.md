# Version 16.1 – Bedienung und Kalender, 30.12.2026

- Kalender: Verschieben und Entfernen offener berechtigter Einplanungen direkt sichtbar. Revision-geprüftes, atomares Entfernen auch bei zwischenzeitlicher Aktualisierung anderer Cloud-Dokumente; keine Löschung von Objekten. Offene flexible Aufträge bleiben nach Entfernen erhalten. Fixtermine, fremde Aufträge und dokumentierte bzw. erledigte Einsätze behalten ihre Schutzgrenzen. Bei ausstehender Synchronisierung wird ein Hinweis angezeigt.
- Mitarbeiter- und Admin-Objektverwaltung: offene Aufträge mit Leistung, Datum und Status; abgeschlossene Arbeiten als aufklappbarer Verlauf; Zähler und Meldung auf Objektebene.
- Admin: getrennte Einplanungs- und Überfällig-Zähler, kompakte Tagesansicht, aufklappbare Team-Wochenübersicht; zentrale Auftragsliste und CSV mit Teamaufträgen, Objektbesuchen und bisherigen Aufträgen.
- Turnus: Teilperioden begrenzt auf verbleibende Tage, Vertragsbeginn berücksichtigt; vorhandene IDs und dokumentierte Einsätze bleiben unverändert. Kein Eingriff in bestehende Unternehmensdaten.
- Fehler: Entwurf im geöffneten Arbeitsbereich wiederherstellbar, Download und revisionsgeprüfter Wiederholungsversuch; unabhängige Offline-Vorgänge einzeln sichern/verwerfen. Neue Mitarbeitertexte auf Deutsch, Englisch und Darija.
- Keine Änderung an firestore.rules; keine erneute Firebase-Veröffentlichung vorgesehen. Die bestehende Freigabe für Planung und Entfernen muss aktiv sein.
- Test: 104 automatisierte Client-/Logiktests bestanden. Nicht gleichbedeutend mit einem durchgängigen Live-Test zweier realer Konten oder einer erneuten Firestore-Simulatorprüfung.
