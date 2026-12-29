# Version 15.7 – Zählerkorrekturen (29.12.2026)

- Monatswert direkt über seine Zelle öffnen und „Ablesung löschen“ bestätigen. Für Admin und Mitarbeitende mit Zählerrecht am freigegebenen Objekt.
- Die Ablesung und ihre Fotos verschwinden aus Monats-/Jahresansicht und neuen PDF-Protokollen. Nachträgliche Eingabe ist möglich. Der Zählerstamm und die übrigen Monate bleiben erhalten.
- Auch historische importierte Werte lassen sich ausblenden; eine Löschmarkierung unterdrückt die Originalspalte, ohne die restliche Quellnotiz zu vernichten. Frühere PDF-Dateien oder alte Sicherungen ändern sich nicht. Alle Geräte müssen 15.7 verwenden.
- Admin: In Zählerdetails „Zähler löschen“ wählen und ausdrücklich bestätigen. Zähler und sämtliche zugehörigen Datensätze werden nach dem Abgleich vollständig entfernt. Bei mehr als 100 Datensätzen ist eine separate Sammellöschung erforderlich.
- Keine Änderung an Firebase-Regeln: Monatslöschung ist eine berechtigte Meter-Aktualisierung (ggf. zusätzliche Löschmarkierung), vollständige Löschung bleibt Administratoren vorbehalten.
- Automatisierte Tests mit synthetischen Datensätzen, einschließlich PDF-Daten, Mehrfachablesungen, historischen Werten, Berechtigungen und Konflikten. Keine echten Zählerdaten für Löschtests verwenden.
