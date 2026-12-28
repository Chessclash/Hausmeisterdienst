# Update 11 – Mitarbeiter- und Teamplanung: Sicherheitskorrektur

**Sicherer Rollout:** Die bestehende App und die bisherigen Firestore-Sammlungen bleiben erhalten. Die neue Ansicht wird erst aktiviert, wenn die App die neue Regel-Freigabe serverseitig erfolgreich prüfen kann. Das Update erzeugt keine Beispieldaten und migriert/löscht keine bestehenden Aufträge, Objekte oder Zähler.

## Aktivieren (Firebase-Konsole)

1. Firebase-Projekt **hausmeisterdienst-1965** öffnen.
2. **Firestore Database → Regeln** wählen, die aktuell veröffentlichten Regeln separat sichern.
3. Den *gesamten* Inhalt von `firestore.rules` aus diesem GitHub-Stand kopieren, im Firebase-Editor vollständig ersetzen und **Veröffentlichen** wählen. Keine Regeln aus verschiedenen Versionen zusammenkopieren. Die App verwendet keine zusätzlichen Firebase-Schlüssel. Kein Testmodus.
4. App in Safari/Chrome neu laden. Falls sie noch die alte Version anzeigt, einmal vollständig schließen und erneut öffnen.
5. Als Admin im Bereich Übersicht **Teamplanung** öffnen. Mitarbeitenden unter Cloud-Team die passenden Objekte und die Berechtigung **Aufträge bearbeiten und erledigen** geben.
6. Einen Testauftrag an ein Testmitglied vergeben, zuerst flexibel, danach einen Festtermin. Ohne tatsächliche Kundendaten testweise arbeiten. Dann als Testmitglied anmelden: Nur freigegebene Objekte und eigene neue Aufträge; flexible Termine auswählen; Festtermin lässt sich nicht verschieben. Im Admin-Konto Termin und Status prüfen. Ein Bedarfsmeldungstest sowie Gerätetest durchführen.

## Architektur und Sicherheit

- Neue Dokumente liegen separat in `workflows` (assignment, request, device), mit transaktionaler Revision, geprüfter Mitgliedschaft und Objektfreigabe. Explizite neue Aufträge und Meldungen werden zusätzlich per Mitglieds-E-Mail eingeschränkt. Geräte sind für Mitglieder des zugeordneten Objekts sichtbar. Admins können alle sehen.
- Altaufträge in `records` sind weiterhin auf Datenbankebene objektbezogen lesbar. Nicht-Admins dürfen aber nur eigene (eindeutig per bestätigter Mitglieds-E-Mail zugewiesene) oder ausdrücklich noch unzugewiesene Altaufträge bearbeiten; das gilt auch bei Planungsrecht. Bestehende Aufträge mit einem bloßen Namen im Feld „Zuständig“ werden nicht gelöscht oder automatisch umgeschrieben; der Admin muss dort die Mitglieds-E-Mail wählen, damit der Auftrag wieder in der Mitarbeiteransicht erscheint. Neu zugewiesene Aufträge werden ohnehin per E-Mail verwaltet. Die vorhandenen Turnus-IDs werden weiterverwendet; die Regeln prüfen nun zusätzlich den echten Tages-/Wochen-/14-Tages-/Monats-/Jahreszeitraum und die Zahl der Slots pro Turnus. Mitarbeitende dürfen offene eigene Turnuseinsätze nur innerhalb des gespeicherten gültigen Zeitraums verschieben; überfällige Alt-Turnusse müssen durch die Leitung neu eingeplant werden.
- Admin erstellt neue flexible Aufträge mit einer Kalenderwoche, oder feste Termine. Der Mitarbeiter kann nur einen erlaubten Tag bestimmen, der Festtermin ist verbindlich. Die Teamplanung und Monatskalender sind synchronisiert, sobald die neuen Regeln aktiv sind.
- Meldungen: Material / Gerät / Schaden, Menge, Notiz, Dringlichkeit, optional Foto. Statusverwaltung durch Admin. Geräte mit Seriennummer, Objekt, Status und Notiz.
- Die neue Mitarbeiteroberfläche hat Deutsch, Englisch und Darija (rechts nach links). Darija ist ein Übersetzungsentwurf; vorhandene Spezialdialoge (u.a. Zähler und Altauftragsdokumentation) nutzen weiterhin die bisherigen deutschen Beschriftungen.

## Prüfstand

Lokale JavaScript-Syntaxprüfungen, bestehende Zugriffstests und UI-Logiktests wurden durchgeführt. Lokale Tests der Kalender- und Zugriffslogik ergänzen die Clienttests; sie sind keine Ausführung der Firestore-Regeln. Eine Live-Prüfung mit zwei angemeldeten Firebase-Nutzern und die Kompilierung der neuen Firestore-Regeln in der Firebase-Konsole sind vor produktiver Nutzung noch erforderlich. Falls der Regel-Editor einen Fehler meldet: **nicht veröffentlichen**, Screenshot senden. Falls neue Firestore-Abfragen einen Index verlangen, den exakt von Firebase genannten Index prüfen; nicht die Sicherheitsregeln lockern.

## Rückfall

Die bisherige App bleibt aktiv, bis die neue Regeln-Freigabe erkannt wird. Bei Problemen die bisherigen gesicherten Regeln wieder veröffentlichen; neue Workflow-Dokumente bleiben vorhanden, sind aber bis zur erneuten Freigabe nicht erreichbar. Bei Rechteentzug durch den Admin werden die Listener neu aufgebaut.
