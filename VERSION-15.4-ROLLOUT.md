# Version 15.4 – Admin-Übersicht und flexible Kalenderplanung

- Übersicht: Heute, Einzuplanen, Überfällig, Neue Meldungen; Tagesliste nach Mitarbeitenden. Keine zweite Wochenplanung auf der Startseite.
- Kalender: Tag/Woche im Vordergrund; Woche mit Tagesauswahl und Einsatzanzahl, ausgewählter Tag als nach Mitarbeiter gruppierte Liste. Monat und Liste bleiben im Menü „Weitere Ansichten“. Filter bleiben erhalten. Einzuplanende Leistungen erscheinen auf Wunsch.
- „Einplanen“ öffnet direkt die Objektauswahl einschließlich flexibler Teamaufträge und weiterer Einsatzarten. Zusammengehörige Turnusleistungen bleiben gebündelt.
- Karte unter „Weitere Bereiche“/„Mehr“; Meldungen, Geräte und Abrechnung separat erreichbar.
- Offene, eigene und undokumentierte Einplanungen können verschoben bzw. aus dem Kalender entfernt werden. Stammdaten bleiben erhalten; Turnusleistungen werden wieder fällig. Flexible Aufträge bleiben als offener Auftrag erhalten; feste Teamtermine können vom Admin zurück in die freie Planung gesetzt werden.
- Entfernen eigener Turnus-/Objektbesuche benötigt Veröffentlichung der passenden firestore.rules (Capability-Prüfung); bis dahin kein neues Löschrecht. Online-Verbindung erforderlich. Kein Löschen fremder oder abgeschlossener Einsätze.
- Veröffentlichung: zuerst Frontend, dann die getesteten Regeln nach Freigabe. Anschließend Login als Admin und Testkonto, eigene und fremde Objekte, Verschieben, Entfernen, Reload, Rückkehr in Planung, Dokumentation und Synchronisierung prüfen. Keine echten Geschäftsdaten für Testlöschungen verwenden.
