# Objektfreigaben – Veröffentlichung

**Nicht als sicher freigegeben, bevor die neuen Firestore-Regeln tatsächlich veröffentlicht und geprüft wurden.** Die bisherigen Regeln geben jedem verifizierten Mitglied Zugriff auf sämtliche Datensätze.

## Änderungen
- Cloud-Team: Rolle, Name, dauerhafte Objektzuordnung, befristete Vertretung bis einschließlich gewähltem Datum, Bearbeitungsrechte. Keine automatische Vergabe an echte Mitglieder.
- Admin-Konten bleiben unverändert und können in der App nicht entfernt oder geändert werden. Teamleitung erhält standardmäßig auch Planungsrechte, Mitarbeitende nicht.
- Mitgliederdokument: role, name, objectIds, temporary (Firestore-Timestamps, Ablauf exklusiv), permissions (jobs, meters, damage, plan). Nur Admins dürfen es anlegen/ändern.
- Abfragen für Nicht-Admins sind auf die freigegebenen Objekte, zugehörige Aufträge und Zähler begrenzt. Unternehmensprofil (Kontakt/Logo) ist gemeinsam; Personal, Material und Objektdatenänderungen bleiben admin-exklusiv. Unverknüpfte Aufträge/Zähler sind nur beim Admin sichtbar. Planungsrecht umfasst Auftragsbearbeitung.
- Ablauf der Vertretung wird serverseitig anhand request.time geprüft. Die Oberfläche lädt Rechte neu und leert Daten bei Änderungen oder Verlust der Verbindung.
- Keine Rechnungsfeld-Berechtigung: finanzielle Informationen in Objekt- oder Auftragsnotizen sind innerhalb des freigegebenen Objekts sichtbar. Hierfür wäre eine Trennung in eigene geschützte Dokumente nötig.

## Reihenfolge
1. Firebase-Projekt hausmeisterdienst-1965 öffnen; aktuelle Regeln sichern. Bestehende Mitglieder ohne Objektberechtigung sind nach Veröffentlichung auf null Objekte begrenzt. Administrator bleibt zugänglich.
2. Regeln zuerst in Emulator/Rules Playground prüfen. Nur dann firestore.rules im Firebase-Projekt veröffentlichen.
3. GitHub-Änderung nach main zusammenführen und GitHub Pages Deployment prüfen.
4. Als Admin Cloud-Team öffnen, jedes vorhandene Mitglied bearbeiten und erlaubte Objekte auswählen. Neue Mitglieder über Einladungsdialog freischalten. Keine Admin-Konten herabstufen.
5. Mit zwei separaten, verifizierten Testkonten prüfen; ausschließlich Testobjekte verwenden. Kein Testkonto erhält Zugriff auf echte Kundendaten ohne gezielte Freigabe.

## Abnahmetests
- Admin liest alle Datensätze, vergibt/entzieht Objektfreigaben; kann weiterhin bestehende Objekte, Mitarbeiter, Materialien bearbeiten.
- Mitglied ausschließlich A: Direktzugriff auf A erlaubt; B, unverknüpfte Datensätze, Mitarbeiter, Material und unbeschränkte records-Abfrage verweigert. Gleichheitsabfragen (kind + payload.objectId bzw. id) für A erlaubt.
- Kein Objekt: ausschließlich gemeinsames Unternehmensprofil; keine Objekt-/Auftrags-/Zählerdaten.
- Teamleitung mit Planungsrecht: Auftrag A anlegen/verschieben, B nicht; Objektstammdaten nicht ändern. Mitarbeiter ohne Planung: Status, Checkliste, Notizen/Fotos bei A; Datum/Zuordnung nicht verändern. Wiederkehrender Auftrag erzeugt genau einen Nachfolger desselben Objekts.
- Zählerrecht aus: Lesen erlaubt, Schreiben abgelehnt; an: nur freigegebene Objekte. Schadensrecht: ausschließlich Schadensmeldungen, wenn sonst keine Auftragsrechte.
- Temporäre Freigabe vor Ablauf erlaubt, nach Ablauf serverseitig verweigert. Änderung/Entzug im geöffneten Browser muss den Arbeitsbereich neu laden und alte Objekte entfernen.
- Keine Selbständerung der Rollen, keine unbestätigten E-Mail-Konten, keine Änderung/Löschung eines Admin-Kontos.

Lokal: node --test tests/access-client.test.cjs; Syntaxprüfung node --check app.js und cloud.js. Firestore-Regel- und Live-Test müssen separat erfolgen.
