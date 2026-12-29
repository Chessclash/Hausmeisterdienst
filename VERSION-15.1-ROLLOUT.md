# Version 15.1 – direkter Mitarbeiterstart

Video vom 29.12.2026: Nach Anmeldung war für einige Zehntelsekunden die alte Verwaltungsnavigation sichtbar, während die separaten Workflow-Abfragen noch liefen. Danach wechselte die Anwendung in den Mitarbeiterbereich; bei erneutem Login desselben Kontos konnte die Profilansicht bestehen bleiben.

- Der Mitarbeiterbereich wird erst eingeblendet, wenn die serverbestätigten Objekt-/Stammdaten und die freigegebenen Workflow-Daten verfügbar sind, unabhängig von deren Ladereihenfolge. Der Anmelde-/Ladebildschirm bleibt bis dahin sichtbar. Fehlende Berechtigungen oder fehlgeschlagene Workflow-Abfragen führen zu einer Fehleransicht mit Wiederholungsmöglichkeit, nie zur alten Verwaltungsoberfläche.
- Ein neuer Login beginnt in der Tagesplanung; Spracheinstellung bleibt erhalten. Bei einer erneuten Prüfung derselben laufenden Sitzung bleibt die gewählte Ansicht erhalten.
- Administratoren werden weiterhin sofort nach Abschluss der Stammdatenabfragen in ihrer regulären Ansicht angezeigt.
- App-Cache und Script-Version wurden angehoben. Keine Datenmigration, keine Änderungen an den Firestore-Regeln. Der Offline-Entwurfsspeicher wird nicht gelöscht.
- 43 Node-Tests erfolgreich, einschließlich simulierter Ladereihenfolge, Cache-Snapshots, Fehler und Sitzungswechsel. Browser-Ausführung mit lokal installiertem Chromium scheiterte am fehlenden Chromium-Programm; ein Realtest mit dem Mitarbeiterkonto bleibt erforderlich.
