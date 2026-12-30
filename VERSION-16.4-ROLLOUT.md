# Version 16.4 – E-Mail immer mit Firmenlogo
Stand: 30.12.2026

- Alle geschäftlichen E-Mail-Entwürfe aus Objekt, E-Mail-Zentrale, Zählerprotokoll und Mitarbeitereinladung verwenden HTML mit eingebettetem Firmenlogo (MIME Content-ID). Kein Textversand, keine Zwischenablage mit Text-Fallback, keine logo-freie Entwurfsoption.
- Ohne Firmenlogo bleibt die E-Mail-Aktion deaktiviert, auch programmatischer Aufruf wird abgelehnt. Standard-Signatur weiterhin aus den Unternehmensdaten.
- Zählerprotokoll als E-Mail mit Logo und PDF-Anhang in einer Datei; PDF-Download bleibt einzeln möglich. Objekt- und Benutzerberechtigung vor Export erneut geprüft.
- EML-Datei muss in einem unterstützten Mailprogramm geöffnet und dort selbst versendet werden. Die App verschickt keine Nachrichten automatisch. Empfangs- bzw. Mailprogramm kann Darstellung beeinflussen. Firebase-Systemmails zur Anmeldung/Passwortänderung bleiben unverändert.
- Keine Firestore-Regel- oder Datenänderungen.
