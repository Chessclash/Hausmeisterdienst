# Version 15.2 – 29.12.2026

## Änderungen
- Aktive Version und Veröffentlichungsdatum in den Administrator-Einstellungen, im Mitarbeiterprofil und auf der Anmeldeseite.
- Update-Prüfung beim Start, Rückkehr zur App (maximal alle fünf Minuten), Wiederherstellung der Verbindung sowie manuell.
- Vergleich der laufenden Version mit der tatsächlich vom Hosting ausgelieferten HTML-Version. Nur bei einer höheren Version erscheint „Jetzt aktualisieren“. Offline- und Verbindungsfehler werden separat angezeigt.
- Neustart ausschließlich nach Bestätigung durch den Benutzer. Offene Dialoge, laufende Eingaben, Schreibvorgänge und noch ausstehende Offline-Änderungen blockieren den Neustart. Keine Entwürfe werden durch die Versionsprüfung gelöscht.
- Sprachumschaltung im Mitarbeiterprofil (Deutsch, Englisch, Darija).
- Versionsgebundener Offline-Cache und Netzwerkabruf der Release-Metadaten. Keine erzwungene Aktivierung des neuen Service Workers bei laufenden Sitzungen.

## Bereitstellung
Keine Änderung an Firebase-Regeln, Datenmodell oder Bestandsdaten erforderlich. Nach dem GitHub-Pages-Deployment die App einmal online öffnen bzw. neu laden, um die neue Versionsanzeige zu erhalten. Anschließend erfolgt die Update-Erkennung innerhalb der App.

## Tests
51 automatisierte Tests mit `node --test tests/*.test.cjs` erfolgreich (inkl. Login-Übergang, Versionsprüfung, Offline-Status, Neustartschutz, Metadaten und Service Worker). Die End-to-End-Abnahme auf einem angemeldeten Mitarbeitergerät und einem Administratorgerät bleibt separat sinnvoll.
