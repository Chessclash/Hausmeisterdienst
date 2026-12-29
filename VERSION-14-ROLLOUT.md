# Version 14 – Kalendernotizen und Zusatzeinsätze

Für Admin, Teamleitung und Mitarbeitende mit freigegebenen Objekten, unabhängig von der Auftragsbearbeitungsberechtigung. Neue Einträge in Tag/Woche, Admin auch Monat/Liste. Ein Objekt, ein Datum, ein Grund, bei Zusatzeinsatz Dauer in Minuten. Der Eintrag gehört automatisch zum angemeldeten Konto. Normale Notizen bleiben von der Abrechnung getrennt.

Die Admin-Übersicht zeigt offene Prüfungen und freigegebene Minuten. Abrechnung: Monat/Objekt auswählen, prüfen, freigeben, CSV exportieren, separat Rechnung erstellen, mit Rechnungsnummer als abgerechnet markieren. Kein automatischer Rechnungsversand, keine Preisannahmen. Erledigte Abrechnungen sind nicht nachträglich änderbar oder löschbar. Einträge bleiben nach Objektentzug im Adminbereich.

## Aktivierung
1. Firebase-Projekt hausmeisterdienst-1965 öffnen, Cloud Firestore → Regeln.
2. Die vollständige neue firestore.rules aus Version 14 einfügen. Vorher alte veröffentlichte Regeln sichern.
3. Regeln testen und veröffentlichen. Die App neu laden und ggf. erneut anmelden.
4. Mit Admin und einem Mitarbeiter (freigegebenes Objekt A, nicht freigegebenes Objekt B) testen: Zusatzeinsatz A, 30 Minuten, Grund; B darf nicht auswählbar sein. Admin sieht A; Mitarbeiter kann eigene neue Einträge ändern, nicht freigeben. Admin prüft und exportiert. Rechnungsnummer ist erforderlich, bereits abgerechnete Einträge sind gesperrt. Normale Notiz erzeugt keine Abrechnungsposition.

Der neue Capability-Check hält die bestehende Anwendung bei älteren Regeln nutzbar. Neue Daten werden in der vorhandenen workflows-Collection mit Revision gespeichert. Keine Migration. Die vorhandene optionale Offline-Warteschlange für Mitarbeiter wird verwendet.

Lokale Prüfung: node --test tests/*.test.cjs. Firebase-Emulator / Live-Accounts wurden nicht geprüft; Veröffentlichung der Regeln und praktischer Zwei-Konten-Test stehen aus.
