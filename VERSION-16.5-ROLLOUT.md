# Version 16.5 – E-Mail öffnen und Firmenlogo einsetzen

- Ersetzt den nicht zuverlässig unterstützten EML-Dateiweg in allen eigenen geschäftlichen E-Mail-Dialogen.
- Kopiert das vorhandene Firmenlogo als PNG über die Bild-Zwischenablage. Öffnet anschließend das Standard-Mailprogramm mit Empfänger, Betreff, Nachricht und Standard-Signatur (mailto).
- Das Logo muss bewusst am Ende der Signatur eingesetzt werden; die Web-App kann es nicht in einem fremden Mailprogramm automatisch einfügen. Kein EML-Download und keine kostenpflichtige Versandfunktion.
- Zählerprotokoll: PDF separat herunterladen und im Mailprogramm anhängen. Der Logo- und Textablauf ist identisch.
- Fehlendes Logo, verweigerte Zwischenablage, ungültige Adressen und entzogene Objektfreigaben verhindern das Öffnen des Entwurfs.
- Firebase-Regeln, Tarif und gespeicherte Unternehmensdaten bleiben unverändert. Firebase-Systemmails für Anmeldung/Bestätigung bleiben unverändert.
- 117 automatisierte Node-Tests bestanden. Browser-Fixture wurde angepasst, konnte mangels installiertem Browser nicht ausgeführt werden. Native Apple-Mail-Übergabe und tatsächliches Einsetzen des Logos sind noch auf iPhone/iPad zu bestätigen.
