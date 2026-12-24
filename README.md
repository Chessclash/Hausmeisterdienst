# Auftrag / Objekt

Eine eigenständige Web-App für Hausmeister mit Wochenplanung (Drag-and-drop), Tageskalender ohne Uhrzeit, Objektverwaltung mit mehreren Kategorien, Deutschlandkarte, Aufträgen, Material und Zählerständen, Schadensfotos und E-Mail-Entwürfen.

## GitHub Pages

1. ZIP-Datei vollständig entpacken.
2. In GitHub ein eigenes Repository öffnen oder anlegen.
3. Über „Add file“ und „Upload files“ die entpackten Dateien direkt in das Hauptverzeichnis des Repositorys hochladen (nicht die ZIP-Datei und nicht den übergeordneten Ordner).
4. Änderungen mit „Commit changes“ speichern.
5. In „Settings“ unter „Pages“ bei „Build and deployment“ die Veröffentlichung aus einem Branch wählen („Deploy from a branch“).
6. Den Hauptbranch (meist `main`) und den Ordner `/ (root)` auswählen und speichern.
7. Wenn GitHub die Seite veröffentlicht hat, den unter „Pages“ angegebenen Link öffnen.

Die App benötigt keinen Server, keinen Build und keine API-Schlüssel. Eine Internetverbindung ist für die Straßenkarte erforderlich; eine vereinfachte Karte steht alternativ zur Verfügung.

## Daten und E-Mails

Die Daten werden lokal im Browser gespeichert. Sie werden nicht in GitHub hochgeladen oder geräteübergreifend synchronisiert. Um vorhandene Daten von der bisherigen App zu übernehmen, dort in Einstellungen eine JSON-Sicherung exportieren und sie in der neuen GitHub-Version importieren. Lege regelmäßig eine Sicherung an.

E-Mail-Entwürfe können in der App erstellt und im lokalen E-Mail-Programm geöffnet werden. Der Versand und das Anhängen von Schadensfotos erfolgen im E-Mail-Programm. Die App speichert keine E-Mail-Zugangsdaten.

Beachte: Die auf GitHub Pages veröffentlichte App kann je nach Repository und Tarif öffentlich erreichbar sein. Keine echten Kundendaten in den Quellcode, in GitHub-Dateien oder in Commits schreiben.
