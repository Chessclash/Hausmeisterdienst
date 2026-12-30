# Version 16.3 – Kompakte Objektverwaltung & E-Mail-Logo
Stand: 30.12.2026

- Admin: Stammdaten (inkl. Leistungen/Turnus) sind der Einstieg ins Objekt; Überblick entfällt als eigener Bereich. Ein Bearbeiten-Knopf, kompakte Kontaktzeile, sechs gleichwertige Bereiche, offene Meldungen als Zähler, keine leeren Stammdaten-Kacheln, kein doppelter Zähler-Link. Zähleransicht führt zurück zum Objekt.
- MA: gleiche kompakte Objektidentität/Kontaktzeile mit bestehenden Freigaben; Notizen aufklappbar, Scan und Melden bleiben direkt erreichbar.
- Bestehendes Firmenlogo aus dem Unternehmensprofil in den Vorlagen. Ohne neues Backend: EML-Entwurf mit UTF-8-Textalternative und inline JPEG per Content-ID (MIME). Die formatierte Zwischenablage bietet HTML und Text (Mailclient kann das Bild beim Einfügen entfernen); normaler mailto-Weg bleibt als Textoption. EML-Entwurfsunterstützung hängt vom Mailprogramm ab. Kein automatischer Versand. PDF und Firebase-Authentifizierungs-E-Mails behalten bestehende Versandwege.
- Keine Änderung an Firebase-Regeln, Berechtigungen, Datenformaten oder bestehenden Unternehmensdaten.
- Tests: Node-Tests für Objektansicht, Navigation, Autorisierung, Logo-MIME, HTML-Escaping und fehlendes Logo. Separater Browser-Test optional (lokaler Chromium fehlt in der Arbeitsumgebung). Live-Versand nicht getestet.
