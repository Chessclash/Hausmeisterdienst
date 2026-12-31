# Version 16.7 – QA-Kandidat (31.12.2026)

**Status: nicht freigegeben.** Ausgangspunkt ist Version 16.6, Commit 42b86fd1e2afefd76dd3d1458b421d7c421cb1ac. Diese Fassung ist nur im Entwicklungszweig vorgesehen. Keine Veröffentlichung der Firebase-Regeln, kein Merge nach main, keine Änderung an produktiven Daten, kein Blaze, kein EML. Testdaten sind synthetisch.

## Umsetzungs- und Prüfstand

| Maßnahme | Stand im Kandidaten / noch zu prüfen |
|---|---|
| Speichern & Synchronisation | Revisionstransaktion, bestätigte Daten unmittelbar in der Ansicht, keine vollständige Abfrage nach jedem Online-Schreibvorgang. Gleichartige Wiederholungen werden erkannt. Gleichzeitige Listener und zwei reale Konten noch nicht geprüft. |
| Konflikte | Unabhängige Felder zusammenführen; gleiche nicht-strukturelle Felder mit Entscheidung zwischen eigenem und Cloud-Wert. Wahl an konkrete Revision/Feldwert gebunden; verknüpfte Felder bzw. Löschen/Anlegen manuell abgleichen. Entwurf in Sitzung, Download möglich. Offline-Outbox hält Entwürfe, meldet Konflikte; Offline-Feldmerge und dauerhaftes autosave eines Online-Konflikts noch offen. |
| Mitarbeiterzuweisung | Mitgliedsliste und Objektfreigabe in Formularen, Namen sofern hinterlegt, bei fehlendem Zugang Auswahl eingeschränkt. Neue Regeln prüfen neue/geänderte Zuordnung. Alte unveränderte Zuweisungen bleiben editierbar. |
| Umplanen/Entfernen | Offene unberührte Planung revisioniert entfernen; Admin kann offene und undokumentierte Aufträge stornieren. Verknüpfte bzw. dokumentierte Einträge geschützt; Änderungen vorhandener Aufträge bleiben möglich. |
| Rückmeldung/Korrektur | Speicherbestätigung nach Serverbestätigung, lokaler Status bei Offline; ausdrücklich ausgewählte Wiederöffnung. Kein unbegrenztes Undo und kein automatisches Wiederherstellen gelöschter Datensätze. |
| TEST | Lesend identifizieren mit Wort TEST und Hinweis auf Verknüpfungen. Keine Daten gelöscht, tatsächliche Treffer produktiv noch nicht geprüft. |
| E-Mail-Adressen | Verwaltung, Technik, Zähler und Rechnungen getrennt. Altadresse bleibt unklassifiziert; kein automatischer Fallback. Neue Rechnungsadresse in admin-only Collection private_contacts. Bestehende Altadresse bleibt aus Kompatibilitätsgründen im bisherigen Objektfeld, nicht vollständig vertraulich migriert. |
| Zählerversand | Eigenständige Objektaktion, gemeinsamer Exportdialog, kompletter objektspezifischer Bericht; allgemeine E-Mail weiterhin direkt am Objekt. |
| PDF & E-Mail | Primär PDF herunterladen, E-Mail mit Empfänger/Betreff/Text öffnen, PDF manuell anhängen, Logo kopieren/einsetzen. Native Teilen-Funktion sekundär; Empfänger kann durch Web Share nicht gesetzt werden. Native iOS-Mail-Übergabe nicht geprüft. |
| Auftragserstellung | Gemeinsames Formular Einzelauftrag, flexibel und Festtermin; alte Aufträge weiterhin editierbar. Einzelauftrag auch ohne Objekt, wenn keine Person zugewiesen wird. Weitere bestehende Spezialdialoge bleiben. |
| Start & Kalender | Heute priorisiert, erledigte Liste einklappbar, vorhandene Tag-/Wochenansicht und Filter behalten. |
| Objektverwaltung | Kontakte im Stammdatenbereich, kompakte Darstellung und direkte Aktionen. |
| Karten/Details | Zuständigkeit/Status, primäre Aktion und weitere Aktionen; vorhandene Funktionen bleiben. |
| Performance/Offline | Nach erfolgreichem Schreiben und Entfernen keine globale Neuladung; Status und vorhandene Outbox; keine gemessenen realen Latenzen. |
| Wiederkehrende Aufträge | Nächster Termin sichtbar, Folgetermin bearbeiten und offene Serie beenden. Umfangreiche Serienbearbeitung (mehrere bereits erzeugte Zukunftstermine in einem Vorgang) noch offen. |
| Auth | Passwort anzeigen und verständlichere Fehlermeldungen; Firmenlogo auf nicht angemeldetem Screen sowie geprüfte Datenschutz-/Hilfe-Seiten noch offen. |
| Rollen | Rolle und bestehende Rechte darstellen, neue Rechnungsadresse separat; Zugriffsentzug muss im Emulator und auf zwei Geräten geprüft werden. |
| Fotos/Zähler | Bestehende Foto-, Erfassungs-, Zählerwechsel- und Korrekturlogik durch Regressionstests abgesichert, echter geräteübergreifender Test offen. |
| Accessibility/Sprachen | Fokusmarkierungen, größere Touch-Flächen und neue Übersetzungen. Vollständige Übersetzungsabnahme, VoiceOver und Schriftgrößentests offen. |
| Navigation/Design | Mobile Layoutkorrekturen, Karte unter Mehr; visuelle Tests auf Safari/Android/Desktop offen. |
| Update | Versionsangabe 16.7; Updateprüfung und Sperre bei Eingaben/Outbox beibehalten, keine automatische Aktualisierung. |

## QA

- 130/130 Node-Tests erfolgreich, darunter bestehende Regressionen und sieben zusätzliche Version-16.7-Tests.
- Drei vorhandene Playwright-Browser-Suiten versucht, aber nicht gestartet: Chromium-Binärdatei fehlt in der lokalen Umgebung. Kein positives Browserergebnis behauptet.
- GitHub-Prüflauf 1: Node-Tests erfolgreich, Browser-Test meldete einen fehlenden optionalen Cloud-Status-Handler im Testadapter; Abfrage defensiv korrigiert. Lauf 2: Kalender- und Mitarbeiter-Navigation im echten Chromium erfolgreich; E-Mail-Browser-Suite im lokalen Objektmodus noch fehlerhaft, lokaler Fallback korrigiert. Emulator konnte wegen Java-Version nicht starten; auf Java 25 umgestellt. Dritter Lauf: beide Kalender-/Mitarbeiter-Suiten erneut bestanden; E-Mail-Suite meldet weiteren lokalen Startfehler (fehlendes Cloud-Objekt im Workflow-Modul), zentraler Guard ergänzt. Firestore Emulator: alle 17 Prüfungen erfolgreich. Vierter Lauf ausstehend.
- Firebase Emulator lokal nicht installiert. 17 separate Firestore-Berechtigungsprüfungen in tests/firebase-16.7.emulator.cjs vorbereitet, lokal nicht ausgeführt; in GitHub-Lauf 3 erfolgreich ausgeführt. Die bisherigen Regeltests sind statischer Natur; sie ersetzen den Emulator nicht.
- Keine realen E-Mail-Nachrichten ausgelöst; keine neuen Testeinträge in der Produktivdatenbank.

## Release-Gates (vor Freigabe)

- [ ] Browser-Suiten erfolgreich und manuelle iPhone/iPad-Prüfung Admin und Mitarbeiter.
- [ ] Firestore-Regeln im Emulator kompilieren, alle vorgesehenen Allow/Deny-Tests erfolgreich; insbesondere private_contacts, objektbezogene Queries, Zuordnung und Entzug.
- [ ] Zwei parallele Sitzungen mit Testdaten: Einplanung, Erledigt, Verschieben/Entfernen, Konflikt und erneutes Öffnen, Offline und Reconnect.
- [ ] PDF vollständig (inkl. Fotos/fehlende Ablesung) und Apple Mail mit korrektem Empfänger prüfen.
- [ ] Altadressen manuell zuordnen und TEST-Treffer einzeln bestätigen; keine automatische Bereinigung.
- [ ] Datenschutz/Support-Inhalte und Übersetzungen abnehmen. Offene Serien-/Offline-Anforderungen entscheiden.
- [ ] Produktionsstand/Regeln sichern, neue Regeln und Frontend in abgestimmter Reihenfolge erst nach expliziter Freigabe veröffentlichen. Neue Admin-Abfrage private_contacts benötigt die neuen Regeln. Kein Testclient gegen Produktions-Firebase starten.
