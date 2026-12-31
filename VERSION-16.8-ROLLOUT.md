# Version 16.8 – E-Mail-Rollen und Zählerprotokoll

Testfassung auf Basis der veröffentlichten Version 16.7 (f5f46bcfbb0c2b48caae71b618cff1df437577bc). Keine Änderungen an produktiven Daten oder Firestore-Regeln.

- Admin: externe E-Mails für alle Objekte; Teamleitung: nur für freigegebene Objekte; Mitarbeitende: interne Meldungen und Zählererfassung/PDF-Download. Externe E-Mail-Aktionen werden ausgeblendet und auch beim direkten Aufruf und unmittelbar vor der Übergabe an das Mailprogramm geprüft. Im Cloud-Modus nur für verbundene, angemeldete Konten mit entsprechender Rolle.
- Zählerprotokoll: eigene Empfängeradresse (kein Rückgriff auf Rechnungsadresse), Firma als vorgesehenes Absenderkonto (sofern in Firmendaten hinterlegt), PDF herunterladen und E-Mail mit Empfänger, Betreff und Text öffnen. Logo kopieren und in die Signatur einfügen. Optional PDF teilen ohne automatischen Empfänger.
- Technische Grenze: Die Web-App kann das "Von"-Konto im nativen Mailprogramm nicht festlegen; dort Firmenkonto auswählen. Kein EML, kein Blaze, kein automatischer Mailversand. Die Einschränkung gilt in der App, nicht für separat geöffnete E-Mail-Programme.
- QA: 134 lokale Node-Tests bestanden. Lokaler Chromium-Start wegen fehlender Browser-Binärdatei nicht möglich. GitHub-PR-Prüflauf und echter iOS-Test noch erforderlich. Keine realen Nachrichten versendet.
