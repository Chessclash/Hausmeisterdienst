# Version 16.0 – Objektzentrale
Stand 30.12.2026. Keine Migration und keine Änderung von Unternehmensdaten durch diesen Code-Commit.

## Änderungen
- Admin: Objektliste mit Meldungsfilter, Überblick, Stammdaten/Leistungen, Meldungen, Inventar/Material und Teamfreigaben; Zähler und Aufträge direkt erreichbar.
- Gemeinsame Meldungs- und Bestandsdaten aus der vorhandenen workflows-Collection; kein doppelter Datenbestand.
- Leistungen vorwählen, pro Leistung Turnus festlegen. Neue Turnusse: 4–7× wöchentlich, zweimal monatlich, quartalsweise, halbjährlich, einmalig, feste Einsatzanzahl (1–99) in einem Zeitraum. Bündelung standardmäßig, separate Einsätze optional. Bereits geplante/erledigte Daten bleiben bei Turnusänderung erhalten.
- Verbleib des Inventars: umgesetzt, entfernt (Verbleib), ausgesondert (Grund). Admin-only Transaktion: aktive Position und unveränderlicher Verlauf werden zusammen gespeichert. MA können Bestandsänderungen melden, keine Verwaltungsaktion ausführen.
- Teamfreigaben am Objekt: nur dauerhafte Objektzuordnung ändern; temporäre Vertretungen und Rechte bleiben bestehen. Administratorkonten werden nicht bearbeitet.
- MA: direkte Objektöffnung aus Kalender, Turnusse und eigene Meldungen am Objekt, Bestandsänderung melden.

## Rollout
1. Alle lokalen Tests ausführen: node --test tests/*.test.cjs.
2. Firebase-Regeln in einem Emulator oder Regeln-Tests mit vollständiger Regelfassung prüfen. Die lokale JS-Simulation ersetzt keine Firestore-Kompilierung. Keine Regeln ohne Zustimmung veröffentlichen.
3. Frontend und Regeln aufeinander abstimmen. Capability /workflow_meta/object_center trennt Erweiterungen von älteren Regeln; bis zur Freigabe sind neue Turnusoptionen/Inventarbewegungen deaktiviert. Vor Nutzung der neuen Turnusse müssen alle Geräte auf 16.0 aktualisieren, weil alte Clients neue Kategorien oder Turnuswerte nicht kennen.
4. Nach Veröffentlichung mit zwei Testkonten prüfen: Admin weist Objekt A zu; MA sieht A, nicht B; MA meldet Material, Admin sieht dieselbe Meldung; Admin setzt Status, MA sieht Status; MA plant 3 kombinierte Besuche für zwei Leistungen 3×/Woche; Admin sieht dieselben Kalendertermine; Admin setzt ein Test-Inventar von A nach B um; aktive Bestände und Verlauf prüfen. Testdaten nur in isolierter Testumgebung anlegen.
5. Rollback: vorherigen Commit und Firestore-Regelversion behalten. Neue Daten vor Downgrade sichern, da 15.9 die neuen Turnuswerte nicht versteht.

## Prüfstand
99 lokale Node-Tests erfolgreich, darunter bestehende Kalender-, Zugriffs- und Synchronisationssimulationen und neue Objekt-/Turnusprüfungen. Browser-Test konnte im Executor nicht starten (Chromium-Binärdatei fehlt); kein verifizierter Live-Test der Firebase-Produktionsumgebung.
