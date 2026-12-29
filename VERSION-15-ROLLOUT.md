# Version 15 – Mitarbeiter-Navigation

Plan · Objekte · Melden · Chat · Profil. Der bestehende Chat wird direkt aus der unteren Navigation geöffnet. Sein Zähler zeigt neue private Nachrichten und Mitteilungen der Geschäftsleitung seit dem letzten Öffnen; Objektgruppen bleiben im Chat zugänglich. Die separate Chat-Schaltfläche oben entfällt nur im neuen Mitarbeiterbereich. Keine Push-Benachrichtigungen.

Geräte befinden sich in einem ausklappbaren Abschnitt des jeweiligen freigegebenen Objekts. Die Defektmeldung übernimmt Objekt und Gerätenamen. Die Admin-Geräteverwaltung bleibt unverändert. Die Meldeauswahl bietet direkt fünf funktionierende Wege: Materialbedarf, Gerätedefekt, Schaden, Zusatzeinsatz, sonstige Kalendernotiz. Mengen werden nur für Material gefragt; Fotos bei Material, Defekt und Schaden bleiben optional. Meldungshistorie zeigt eigene freigegebene Objekte; neue Dialoge in Deutsch, Englisch und Darija.

Belegerfassung für DATEV und DATEV-Belegübergabe bleiben der nächsten Ausbaustufe vorbehalten. Kein inaktiver Platzhalter.

**Keine neuen Firebase-Regeln, keine Datenmigration.** Version 14-Regeln bleiben unverändert. Neue App nach dem Laden aus GitHub Pages aktualisieren bzw. schließen und erneut öffnen.

## Prüfung
`node --test tests/*.test.cjs` – lokale Funktions- und Regressionsprüfungen, keine Produktionsdaten.
Optional: `node tests/employee-nav.browser.cjs` mit Playwright und installiertem Chromium (`CHROMIUM_PATH` falls nötig). Der Browserstart war in der Entwicklungsumgebung nicht möglich (Chromium-Binärdatei fehlt). Daher sind die reale mobile Darstellung und der Live-Klicktest mit Mitarbeiterkonto noch ausstehend.
