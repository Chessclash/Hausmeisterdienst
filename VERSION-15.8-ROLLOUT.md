# Version 15.8 – Inventar, Material und Defektmeldungen

- Mitarbeiterdialog „Melden“: zusätzlich Inventar / Material erfassen. Objekt aus freigegebenen Objekten wählen oder aus Objektansicht starten. Name, Menge, Einheit, optional Seriennummer, Standort/Hinweis und Foto.
- Objektansicht zeigt Inventar (auch bisherige Geräte) und Verbrauchsmaterial separat. Von jedem Artikel aus kann eine passende Defekt- bzw. Bedarfsmeldung erstellt werden.
- „Defekt melden“: vorhandenes Inventar des ausgewählten Objekts verknüpfen oder sonstigen Defekt frei beschreiben (z. B. Leuchte im Treppenhaus). Objektwechsel setzt Artikelauswahl zurück.
- Materialbedarf: vorhandenen Materialartikel wählen oder frei beschreiben. Meldung ohne automatischen Einkauf oder Bestandsabzug.
- Admin: Meldungen & Team → Inventar & Material; Objekt-/Typfilter, Bestand und Gerätestatus bearbeiten, verknüpften Artikel aus Meldung öffnen. Bestehende Geräte bleiben erhalten. Zentraler alter Materialbereich bleibt unverändert.
- Mitarbeiter dürfen für freigegebene Objekte neue Artikel erfassen, jedoch keine vorhandenen Inventarbestände eigenständig bearbeiten/löschen. Keine neue Einkaufsberechtigung. Regel prüft zusätzlich Existenz des Objekts, Revision und Objekt-/Typzuordnung einer Meldung.
- Die neue Erfassungsfunktion wird für Mitarbeitende über den Regelzugriff auf /workflow_meta/inventory freigeschaltet. Bis dahin funktionieren bestehende Meldungen; Inventarerfassung ist für Mitarbeitende gesperrt. Nach Veröffentlichung neu anmelden bzw. die App aktualisieren.
- Übersetzungen der neuen Mitarbeiterdialoge: Deutsch, Englisch, Darija. Bestehende Offline-Warteschlange wird genutzt. Doppelterfassung wird clientseitig geprüft; gleichzeitige unabhängige Eingaben sind nicht serverseitig dedupliziert.
- Prüfung: 88 automatisierte lokale Tests einschließlich simulierter Regelprädikate bestanden. Lokaler Chromium-Browsertest konnte wegen fehlender Browser-Binärdatei nicht gestartet werden; keine produktiven Testdaten geschrieben. Regelkompilierung bei Veröffentlichung in Firebase kontrollieren.
