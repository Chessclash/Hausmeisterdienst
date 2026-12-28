# Update 12 — Offline-Erfassung, Sprachen und Teamchat

## Veröffentlichung und Aktivierung

- Bestehende Cloud-Daten, Objektfreigaben, Arbeitsplanung und Firebase-Konfiguration bleiben unverändert.
- GitHub Pages lädt die aktualisierte Web-App. Es ist keine Datenmigration erforderlich.
- Offline-Erfassung und die erweiterte Mitarbeitersprache funktionieren mit den bisherigen Version-11-Regeln.
- Chat wird erst aktiv, wenn die vollständige neue `firestore.rules` im bestehenden Firebase-Projekt veröffentlicht wurde. Die App prüft `chat_meta/access`; das Dokument muss nicht angelegt werden.
- Nach dem Veröffentlichen einmal mit dem Admin anmelden, damit die Kontaktliste generiert wird; danach mit einem Mitarbeiterkonto testen. Die Liste enthält betriebliche Kontakt-E-Mails, Anzeigenamen und Admin-Kennzeichnung. Änderungen der Mitglieder in der App aktualisieren diese Liste.

## Bedienung

**Mitarbeiter:** Profil → Sprache / Offline-Erfassung. Deutsch, Englisch und marokkanische Darija (arabische Schrift, Rechts-nach-links). Feste UI-Texte werden übersetzt; freie Notizen, Kundenangaben, Auftrags- und Checklisteninhalte bleiben im Original. Login/technische Sonderfälle sind nicht vollständig übersetzt. Zählererfassung: Monats-/Jahresübersicht oder Fotos, einzelne oder mehrere Ablesungen.

**Offline:** Nur auf einem vertrauenswürdigen persönlichen Gerät aktivieren. Online anmelden und die freigegebenen Objekte laden. Die geöffnete App kann bei Verbindungsverlust bis zu zwölf Stunden seit letzter serverseitiger Prüfung weiterarbeiten (befristete Freigaben können früher enden). Geöffnete Daten bleiben ausschließlich im Arbeitsspeicher; IndexedDB enthält nur wartende Änderungen, nicht den kompletten Datenbestand. Nach einem Neustart ohne Verbindung muss zuerst der Zugang online geprüft werden; bereits lokal gespeicherte Änderungen bleiben erhalten. Die App synchronisiert bei geöffnetem Fenster und Verbindung; kein Hintergrundversand bei geschlossener App versprochen. Bei Konflikten erfolgt kein stilles Überschreiben: Profil → Erneut synchronisieren oder explizit verwerfen. Vor Abmelden mit wartenden Änderungen erscheint eine Bestätigung; Verwerfen löscht diese lokalen Entwürfe. Der Gerätespeicher ist nicht zusätzlich Ende-zu-Ende-verschlüsselt; Browserdaten löschen kann Entwürfe löschen.

**Nachrichten:** Schaltfläche im Kopfbereich; private Nachrichten an ausgewählte Mitglieder, Objektgruppen und Mitteilungen der Geschäftsleitung. Ein Foto pro Nachricht; in Objektgruppen einen vorhandenen Auftrag verlinken; wichtige Mitteilungen können explizit bestätigt werden. In-App-Zahl für neue Direktnachrichten und Mitteilungen seit Öffnen des Chats. Kein Push oder WhatsApp-Versand, keine automatische Übersetzung freier Nachrichten. Private Nachrichten sind auf App-Ebene nur für Absender/Empfänger lesbar; Firebase-Projektinhaber können über administrative Konsole/API auf Daten zugreifen. Nachrichten bleiben unverändert gespeichert; keine Lösch-/Archivierungsfunktion in dieser ersten Version. Bei aktivierter Offline-Erfassung werden Nachrichten auch mit stabiler ID zwischengespeichert und erst nach serverseitiger Bestätigung als gesendet behandelt.

## Abnahme vor breiter Nutzung

1. Admin und zwei Mitarbeiter A/B mit unterschiedlichen Objekten, E-Mails bestätigt. Anmeldung, Kalender und Zähler prüfen.
2. A schreibt dem Admin, dann B. B sieht nicht A–Admin. Admin sieht nicht A–B. A kann ausschließlich eigene Objektgruppen öffnen; nach befristetem Ablauf oder Entzug sollte der Zugriff abgelehnt werden.
3. Admin schreibt wichtige Mitteilung; A bestätigt; Admin prüft Lesestatus. Mitarbeiter können nicht selbst Ankündigungen veröffentlichen. Test direkt gegen Firestore mit Emulator (nicht nur Sichtbarkeit im UI).
4. Mitarbeiter aktiviert Offline-Erfassung, lädt Daten im WLAN, schaltet Flugmodus ein. Auftrag abhaken, Zählerstand/Fotodokumentation erfassen, Bedarf melden, Chat schreiben. Wartende Anzahl prüfen. Wieder online und App offen lassen: genau einmal übertragen, Admin sieht Einträge.
5. Dasselbe Objekt bzw. denselben Eintrag gleichzeitig auf einem zweiten Gerät bearbeiten; beim Konflikt keine Überschreibung. Prüfen, ob lokale Warteschlange bleibt, und ggf. manuell abgleichen.
6. App mit wartenden Änderungen schließen, online neu öffnen: erneute Freigabe und Übertragung prüfen. Abmelden/anderes Konto: keine fremde Warteschlange oder Nachrichten sichtbar.
7. Sprachwechsel und Layout an iPhone/Android testen; Darija mit Muttersprachler prüfen.

## Ausgeführte lokale Tests

`node --test tests/*.test.cjs` — 19 Tests, einschließlich bisheriger Turnus-/Zugriffstests, Outbox-Konflikte, Chat-Regelmodell und Übersetzungsschlüssel. JS-Syntaxprüfungen erfolgreich. Kein Firebase-Emulator oder Produktionskonto verfügbar: Regeln sind nicht serverseitig kompiliert oder live getestet; dies bleibt Abnahmeschritt.
