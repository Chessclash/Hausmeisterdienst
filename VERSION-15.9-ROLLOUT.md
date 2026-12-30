# Version 15.9 — Nachrichten und Hauptnavigation

- Direkter Einstieg in den privaten Posteingang; Objektgruppen bleiben erhalten. Absender, Rolle, Zeitpunkt, letzte Nachricht und ungelesene Anzahl pro Unterhaltung. Frühere Mitteilungen werden nicht angezeigt, bleiben aber in Firestore gespeichert.
- „Neu“ erlaubt Auswahl einzelner oder mehrerer berechtigter Mitglieder. Jede Person erhält ein eigenes unveränderliches privates Nachrichtendokument; keine versteckte Gruppenkonversation. Bei Teilfehlern bleiben Text und noch nicht bestätigte Empfänger verfügbar. Wiederholungen verwenden dieselben Nachrichtenschlüssel. Die Offline-Erfassung speichert getrennte Vorgänge im bestehenden, personenbezogenen Outbox-Speicher.
- Unread-Zustand pro Unterhaltung auf dem jeweiligen Gerät; kein Zurücksetzen aller Chats beim Öffnen.
- Eigenständige, offlinefähige Vektor-Liniensymbole für die Hauptnavigation in Admin- und Mitarbeiteransicht einschließlich „Mehr“, Auswahlzustand und Nachrichtenindikator. Beschriftungen bleiben erhalten.
- DE/EN/marokkanische Darija im Mitarbeiterdialog.
- Keine Änderung an Firebase-Regeln, bestehenden Nachrichten oder Kunden-/Objektdaten. Die bereits bestehenden Firestore-Regeln für Direktnachrichten und Objektgruppen bleiben maßgeblich.
- Vor Veröffentlichung: 95 lokale automatisierte Tests einschließlich simulierten Einzel-/Mehrfachversands, Teilfehler/Retry, Offline-Outbox, Empfänger- und Ansichtsgrenzen, Menüsymbole und Sprachvarianten bestanden. Der lokale Playwright-Browser konnte mangels Chromium-Binary nicht starten; keine Live-Nachrichten an echte Mitarbeitende versendet. Ein Praxistest mit zwei Testkonten nach Veröffentlichung wird empfohlen.
- App-Cache und sichtbare Versionsnummer wurden gemeinsam aktualisiert: workflow159.
