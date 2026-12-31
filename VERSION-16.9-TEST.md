# Version 16.9 — Testentwurf (31.12.2026)

**Nicht produktiv freigeben.** Ausgangspunkt 16.8; separater GitHub-Branch. Keine Datenmigration, keine Änderung an produktiven Firebase-Regeln, kein Blaze. Browser-Tests ausschließlich mit synthetischen Daten, Rules-Tests ausschließlich im Emulator.

## Neu in diesem Entwurf
- Dauerhafte, UID-/Projekt-bezogene Konfliktentwürfe in IndexedDB: betroffene Datensätze statt kompletter Datenbank, Vergleich, Download, gezieltes Verwerfen, konfliktfreie bestehende Records zurückführen. Workflow-Konflikte, Neuanlagen und Löschungen bleiben manuell zu prüfen. Lokale Gerätespeicherung ist kein Cloud-Backup.
- Deterministische IDs für neue Aufträge plus Abgleich älterer offener Aufträge. Unveränderte bestehende IDs. Dieselbe moderne ID wird in beiden Auftrags-Collections auch bei paralleler Erstellung ausgeschlossen. Ältere IDs und unterschiedliche semantische Auftragsarten sind nicht vollständig durch eine zentrale Unique-Constraint abgesichert.
- Objektarchiv mit Reaktivierung und unveränderter Historie; offene Einsätze müssen zuerst behandelt werden. Firebase prüft aktive Objekte bei neuen Einsätzen.
- Papierkorb für **durch Admin entfernte, undokumentierte offene Einsätze (Gruppen bis vier)** und transaktionale Wiederherstellung; Original muss frei sein und Berechtigungen müssen weiterhin stimmen. Die zuletzt entfernten Einsätze lassen sich direkt rückgängig machen; Mitarbeitenden-Entfernung ist noch nicht im Papierkorb.
- TEST-Kandidaten einzeln öffnen/archivieren oder kontrolliert entfernen; keine Bereinigung echter Daten ohne Prüfung.
- Begrenzung neuer und bestehender Einzelauftragsserien nach Datum/Anzahl und Fortsetzung über Folgeauftrag, mit serverseitiger Prüfung von Serien-ID, Folgezähler und Begrenzung. Vollständige Bearbeitung beliebiger zukünftiger Festtermin-/Flex-Serien ist noch offen.
- Objektadresse in Einzelauftrag maßgeblich; historische abweichende Adresse bleibt erhalten; explizite Abweichung im Formular.
- Dauerhafte Objektfreigabe direkt bei Admin-Zuweisung (Bestätigung, Transaktion).
- Globale Suche aus bereits geladenem, berechtigtem Datenbestand; Admin und Mitarbeitende, keine Rechnungsadressen.
- Letzte Änderung je Datensatz, Mitarbeiter, Zeitpunkt, Revision; **kein vollständiges unveränderbares Änderungsprotokoll**.
- Firmenname und App-Symbol im Login (Original-Firmenlogo als freigegebene öffentliche Datei erforderlich); Hilfehinweis, keine erfundenen Rechtstexte.
- Lesende Admin-Vorschau eines Mitglieds (keine echte Anmeldung), kurze Einführung DE/EN/Darija, Fokus und mobile Umbrüche. Keine erneute Vollprüfung aller Übersetzungen/VoiceOver.
- Vorbestehender Fehler in der Erzeugung von Turnus- und manuellen Objektaufträgen (nicht definierte Variable d) korrigiert.

## Vor Veröffentlichung
1. Alle Unit-, Browser- und Firebase-Emulatortests erfolgreich; ggf. Fehler beheben.
2. Admin, Teamleitung, Mitarbeiter und entzogene Rechte in isoliertem Testprojekt mit echten Testkonten prüfen; iOS/Android inkl. Foto, Zählernummer/-stand, PDF, E-Mail, OCR, offline/reconnect und Entwurf bei Reload.
3. Vollständiges Änderungsprotokoll, umfassender Papierkorb/Undo, Serienverwaltung, semantische Eindeutigkeit für Altaufträge und verschiedene Auftragsarten, Archivierungsrennen zwischen zwei Benutzern, responsive/Accessibility und noch fehlende Übersetzungen abschließen. Performance mit realistischen Datenmengen messen.
4. Rechtsinhalte und Logo freigeben lassen. TEST-Kandidaten in realem Bestand nur lesend prüfen, konkrete Liste ausdrücklich bestätigen.
5. Regeländerungen, Code und Rollback auf 16.8 in einer separaten Freigabe bestätigen. Vorher kein Merge oder Firebase-Deployment.
