# Version 16.6 – Zählerprotokolle per E-Mail

- In der E-Mail-Vorlage am Objekt öffnet „Zählerprotokoll (PDF)“ den gleichen Exportdialog wie unter Zählerstände. Das Objekt steht fest; Berichtsmonat und Jahresübersicht/Monat mit Vormonat sind wählbar.
- Der gemeinsame PDF-Generator enthält sämtliche Zähler des ausgewählten Objekts einschließlich noch nicht abgelesener Zähler, die Tabellenwerte und die Fotos des Berichtsmonats.
- PDF per E-Mail vorbereiten: Firmenlogo wird in die Zwischenablage kopiert; die zweite Schaltfläche übergibt eine echte application/pdf-Datei über das native Teilen-Menü. Dort Mail auswählen, Empfänger übernehmen, Nachricht prüfen und Logo einsetzen.
- Die Web Share API kann keinen E-Mail-Empfänger vorgeben; manche Mailprogramme übernehmen Titel/Text unterschiedlich. Der alternative Ablauf „PDF manuell anhängen“ lädt die PDF separat herunter und öffnet einen vorausgefüllten E-Mail-Entwurf.
- Die PDF alleine kann unabhängig vom Logo heruntergeladen werden. Die App sendet keine E-Mail selbst. Keine Änderung an Firebase-Regeln, Tarif oder vorhandenen Daten.
- 123 automatisierte Tests bestanden. Mit Testdaten erzeugte PDF wurde zusätzlich mit pdftotext ausgelesen; die simulierte native Dateiübergabe und beide Rollen wurden geprüft. Der Browser-Fixture-Test ist angepasst, native Apple-Mail-Übergabe auf dem iPhone/iPad nicht in dieser Umgebung ausführbar.
