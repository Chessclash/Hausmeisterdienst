# Auftrag / Objekt – gemeinsamer Unternehmens-Arbeitsbereich

Diese Version erweitert die bisherige mobile GitHub-Pages-App um Firebase Authentication und Cloud Firestore. Alle freigegebenen Mitarbeitenden eines Unternehmens arbeiten mit denselben Aufträgen, Objekten, Kalenderdaten, Materialien, Zählerständen und Fotos. Jede Person hat ein eigenes Konto. Ein Firebase-Projekt gehört genau einem Unternehmen.

## 0. Vor dem Update: Daten sichern

In der bisherigen App unter **Mehr → Einstellungen** die JSON-Datensicherung exportieren. Die Datei sicher aufbewahren. Nicht auf GitHub hochladen! Ohne Firebase-Konfiguration arbeitet die neue Version weiterhin mit lokalen Daten; nach der Aktivierung werden lokale Daten nicht automatisch mit der Cloud vermischt.

## 1. Firebase-Projekt anlegen

1. Öffne https://console.firebase.google.com/ am Computer und melde dich mit deinem Google-Konto an.
2. Klicke auf **Projekt erstellen** (Create a project).
3. Gib einen Namen ein, z. B. `Auftrag Objekt – Mein Unternehmen`.
4. Google Analytics kannst du für diese App deaktivieren.
5. Erstelle das Projekt und warte, bis die Projektübersicht erscheint.
6. Belasse den Spark-Tarif zunächst, sofern seine Kontingente ausreichen. Für diese Version ist Cloud Storage nicht nötig.

## 2. Web-App registrieren

1. In der Projektübersicht auf das Web-Symbol **</>** klicken.
2. App-Spitzname: z. B. `Auftrag Objekt Web`.
3. Firebase Hosting nicht aktivieren, wenn die App bereits auf GitHub Pages liegen soll.
4. App registrieren. Die Konsole zeigt einen Block mit `const firebaseConfig = { ... }`.
5. Entpacke die ZIP-Datei auf deinem Computer.
6. Öffne `firebase-config.js` im Texteditor. Ersetze den leeren Inhalt des Konfigurationsobjekts durch die von Firebase angegebenen Werte. Die Zuweisung muss weiterhin mit `window.FIREBASE_CONFIG =` beginnen:

   ```js
   window.FIREBASE_CONFIG = {
     apiKey: "DEIN_WERT",
     authDomain: "DEIN_PROJEKT.firebaseapp.com",
     projectId: "DEIN_PROJEKT",
     appId: "DEINE_APP_ID"
   };
   ```

   Du kannst auch die weiteren Werte aus dem Web-Konfigurationsobjekt wie messagingSenderId und storageBucket übernehmen. Speichere die Datei. Die obigen Platzhalter sind keine funktionierende Konfiguration.
7. Falls du die Konfiguration später wiederfinden willst: Zahnrad → Projekteinstellungen → Allgemein → Meine Apps → SDK-Einrichtung und Konfiguration.
8. Niemals Service-Account-Schlüssel, Passwörter oder private Zugangsdaten in der Web-App oder in GitHub speichern.

## 3. E-Mail-Anmeldung einschalten

1. In der linken Firebase-Navigation **Authentication** öffnen.
2. **Loslegen / Get started** wählen.
3. Reiter **Sign-in method / Anmeldemethode** öffnen.
4. Anbieter **E-Mail/Passwort** auswählen und den Schalter für E-Mail/Passwort aktivieren; E-Mail-Link-Anmeldung ist nicht erforderlich.
5. Speichern.
6. In Authentication unter **Settings / Einstellungen → Authorized domains / Autorisierte Domains** die Domain deiner GitHub-Pages-Seite hinzufügen. Beispiel: Die Seite `https://beispiel.github.io/hausmeister/` hat als Domain `beispiel.github.io`. Kein https://, kein Pfad.
7. Optional unter Authentication → Templates die Standard-E-Mails für die E-Mail-Bestätigung und Passwort-Wiederherstellung prüfen.

## 4. Cloud Firestore anlegen und absichern

1. Im Firebase-Menü **Firestore Database** auswählen (nicht Realtime Database).
2. **Datenbank erstellen** klicken.
3. Falls gefragt: Standard Edition und Datenbank-ID `(default)` wählen.
4. Passenden europäischen Standort wählen, z. B. Frankfurt, wenn angeboten. Der Standort lässt sich später nicht einfach ändern.
5. **Produktionsmodus** auswählen und die Datenbank erstellen. Nicht den offenen Testmodus verwenden.
6. Öffne in der Datenbank den Reiter **Regeln / Rules**.
7. Öffne die Datei `firestore.rules` aus diesem ZIP mit einem Texteditor. Kopiere den gesamten Inhalt.
8. Markiere im Firebase-Regel-Editor alles und ersetze es durch den kopierten Inhalt.
9. Klicke **Veröffentlichen / Publish**. Prüfe, dass die Regeln erfolgreich veröffentlicht sind.

Die Regeln erlauben den Zugriff auf Unternehmensdaten ausschließlich nach Anmeldung, bestätigter E-Mail-Adresse und ausdrücklicher Freigabe. Ein normales Teamkonto darf keine Administratoren ernennen, keine Mitarbeitenden freigeben, Unternehmens-/Mitarbeiterprofile ändern oder Datensätze löschen. Teamkonten sehen alle betrieblichen Datensätze und können Aufträge, Objekte, Materialien und Zählerstände bearbeiten. Keine Mandantenmischung: Für eine weitere Firma ein eigenes Firebase-Projekt verwenden.

## 5. Deinen eigenen Administrator eintragen

1. Im Firestore-Reiter **Daten / Data** auf **Sammlung starten / Start collection** klicken.
2. Sammlungs-ID: genau `members`.
3. Dokument-ID: deine echte E-Mail-Adresse in **Kleinbuchstaben**, z. B. `chef@beispiel.de`. Keine automatisch erzeugte ID.
4. Feld hinzufügen:
   - Feldname: `role`
   - Typ: `string` (Zeichenfolge)
   - Wert: `admin`
5. Speichern. Es muss also ein Dokument unter `members/deine-adresse` mit dem Feld `role: "admin"` existieren.
6. Das ist zunächst nur die Zugangsfreigabe. Das persönliche Konto erstellst du später in der App. Die Adresse muss wirklich dir gehören.

## 6. Dateien nach GitHub hochladen

1. Öffne das GitHub-Repository, in dem deine bisherige App liegt.
2. Wähle **Add file → Upload files**.
3. Lade die entpackten Dateien aus dem ZIP hoch, nicht die ZIP-Datei selbst. `index.html`, `firebase-config.js`, `cloud.js`, `app.js` usw. müssen auf derselben Ebene liegen bzw. im bereits verwendeten Pages-Ordner.
4. Alte gleichnamige Dateien ersetzen. Commit durchführen.
5. Falls Pages noch nicht aktiviert ist: Repository → Settings → Pages → Deploy from a branch → main → / (root), sofern der Stammordner dein Veröffentlichungsort ist.
6. Öffne die GitHub-Pages-Adresse. Warte gegebenenfalls auf das neue Deployment. Falls auf einem Handy noch die alte Version erscheint: aktualisieren, die installierte Web-App erneut öffnen, und gegebenenfalls nach Sicherung der lokalen Daten den Website-Cache zurücksetzen.
7. Die Firebase-Regeln werden **nicht** allein durch den GitHub-Upload aktiviert; Schritt 4 ist Pflicht. Die optionalen `firebase.json` und `firestore.indexes.json` werden nur für eine spätere Firebase-CLI-Verwaltung benötigt.

## 7. Zum ersten Mal anmelden

1. Öffne die aktualisierte App.
2. Wähle **Konto erstellen**.
3. Registriere dich mit genau der E-Mail-Adresse, die in Schritt 5 als Administrator freigegeben wurde. Wähle ein starkes, individuelles Passwort.
4. Öffne dein E-Mail-Postfach und den Bestätigungslink. Prüfe bei Bedarf den Spam-Ordner.
5. Kehre zur App zurück und klicke **Bestätigung prüfen**.
6. Nach erfolgreicher Anmeldung erscheint oben **Cloud verbunden** und **Cloud-Team**.
7. Wenn gewünscht, importiere jetzt deine alte JSON-Datensicherung über **Mehr → Einstellungen → Import**, bevor du neue Datensätze anlegst. Nur ein Administrator kann eine vollständige Sicherung importieren, und nur solange der Cloud-Arbeitsbereich leer ist. Der Import ist auf 100 Datensatzänderungen und etwa 5 MB codierten Inhalt begrenzt. Größere Altbestände müssen gesondert migriert werden. Fotos werden bei Bedarf verkleinert. Die ursprüngliche Sicherung unbedingt behalten.
8. Falls du den Export vergessen hast, bietet Cloud-Team auf dem ursprünglichen Gerät und der ursprünglichen Website-Adresse unter Umständen **Frühere lokale Daten sichern** an.

## 8. Mitarbeitende einladen

1. Als Administrator in der App **Cloud-Team** öffnen.
2. **Mitarbeitende freigeben** wählen.
3. Die echte E-Mail-Adresse eingeben und **Zugang freigeben** anklicken.
4. Über **E-Mail-Programm öffnen** die vorbereitete Einladung aus deinem Mailprogramm verschicken. Die App verschickt diese Einladung nicht selbst im Hintergrund.
5. Die eingeladene Person öffnet den App-Link, erstellt ihr persönliches Konto mit genau dieser E-Mail-Adresse, bestätigt die E-Mail und meldet sich an.
6. Sie sieht die freigegebenen Unternehmensdaten. Im Cloud-Team kannst du ihr den Zugriff später entziehen.

## 9. Unbedingt mit zwei Handys prüfen

- Auf Handy A mit dem Administratorkonto, auf Handy B mit einem eingeladenen Teamkonto anmelden.
- Auf A ein Testobjekt und einen Auftrag anlegen. Auf B prüfen, ob sie erscheinen.
- Auf B den Auftrag im Wochenkalender verschieben und als erledigt markieren. Auf A die Änderungen prüfen.
- Einen Zählerstand mit Testfoto hinzufügen und den PDF-Export nach Objekt prüfen.
- Einen nicht freigegebenen Testaccount registrieren und verifizieren: Er darf keine Unternehmensdaten sehen.
- Als Teamkonto versuchen, Unternehmensdaten zu ändern oder eine Freigabe zu erteilen: Das darf nicht möglich sein.
- Testen, was bei unterbrochenem Internet geschieht. Bei gleichzeitigem Bearbeiten desselben Datensatzes meldet die App einen Konflikt, falls die zuvor geladene Revision nicht mehr aktuell ist. Nicht synchronisierte Änderungen können als Sicherungsentwurf heruntergeladen werden.

## Hinweise zum Betrieb

- Die Cloud-Version benötigt eine Internetverbindung zum Speichern. Es gibt keine vollständige Offline-Synchronisierung.
- Die Oberfläche, die Kalenderansicht ohne Uhrzeiten, Kategorien, Karte, E-Mail-Entwürfe, Unternehmenslogo, QR-Visitenkarte und Zähler-PDFs bleiben erhalten.
- Fotos werden komprimiert und direkt in den Firestore-Datensätzen gespeichert: höchstens vier pro Zählerstand/Auftrag, je Foto maximal 170.000 Zeichen in Daten-URL-Kodierung. Das spart eine zusätzliche Storage-Einrichtung, begrenzt aber Bildqualität und Gesamtkapazität. Für hohe Foto-Mengen ist eine eigene Dateispeicher-Lösung sinnvoll.
- Firebase hat Nutzungs- und Speicherkontingente; aktuelle Details: https://firebase.google.com/docs/firestore/quotas . Die Spark-Stufe ist nicht unbegrenzt. Überwache regelmäßig den Verbrauch. Größere Betriebe benötigen ggf. eine weiterentwickelte Architektur.
- In den Auftrags- und Zählerkarten kann die E-Mail der letzten bearbeitenden Person angezeigt werden. Das ist kein vollständiges Änderungsprotokoll.
- Sicherungen enthalten ggf. personenbezogene Daten und Fotos. Niemals diese Sicherungen öffentlich ablegen oder auf GitHub hochladen. Für produktiven Einsatz Zugriffe, Datenschutzanforderungen, Aufbewahrung und Datensicherung mit dem Unternehmen abstimmen.
- Die Paketversion enthält keine Firebase-Konfiguration eines echten Projekts. Syntax und simulierte Synchronisierung, Anmeldung, Konflikterkennung und Abmeldung wurden geprüft. Ein echter Firebase-Test (einschließlich Sicherheitsregeln) und ein Test auf zwei unterschiedlichen Geräten sind vor produktiver Nutzung noch erforderlich.

## Offizielle Hilfe

- Web-SDK: https://firebase.google.com/docs/web/setup
- E-Mail/Passwort: https://firebase.google.com/docs/auth/web/password-auth
- Firestore: https://firebase.google.com/docs/firestore/quickstart
- Sicherheitsregeln: https://firebase.google.com/docs/firestore/security/get-started

## Aktualisierung: Karte und Startseite

Die Startseite zeigt unter **Handlungsbedarf** dringende und überfällige Aufträge anstelle des allgemeinen Fortschrittsbalkens. Die separate Einsatzkarte wurde entfernt. Unter **Karte** lassen sich Objekt- und Auftragsstandorte gemeinsam oder einzeln anzeigen. Filter: Stadt, Kategorie, Objekt, Auftragsdatum und Status. Datums-/Statusfilter betreffen nur Aufträge. Wenn keine präzisen Koordinaten vorliegen, wird bei bekannten Städten eine deutlich beschriftete ungefähre Stadtposition angezeigt; bei anderen Orten kann ein Pin manuell gesetzt werden. **Mein Standort** fragt die Geräteposition erst beim Antippen ab und speichert sie nicht in Firebase. **Route** öffnet die Routenberechnung in Google Maps anhand der hinterlegten Adresse oder Position, ab dem eigenen Standort sofern dort freigegeben. Die Navigation findet außerhalb der App statt und erfordert Internet. GPS und die Navigation müssen mit einem echten Mobilgerät geprüft werden.

## Turnusplanung je Objekt

Unter **Objekte → Objekt öffnen → Bearbeiten** zunächst eine oder mehrere Kategorien auswählen und je Kategorie den Turnus und das Startdatum eingeben. Nach Bedarf bleibt manuell. Die Wochenplanung zeigt alle offenen fälligen Turnus-Einsätze bis zum Ende der ausgewählten Woche, einschließlich nicht eingeplanter Rückstände. Ein Einsatz wird beim Einplanen (per Griff ziehen oder über den Button Einplanen) zu einem echten Auftrag mit festem, eindeutigem Schlüssel; er erscheint dann auch im Kalender. Bei gleichzeitigem Einplanen desselben Einsatzes meldet die Cloud einen Änderungskonflikt, anstatt ein Duplikat zu erstellen. Mit **Erledigen** wird der Einsatz durchgestrichen und das Erledigungsdatum sowie bei Cloud-Nutzung die Konto-E-Mail erfasst. Eine bereits eingeplante Aufgabe bleibt auch bei einer Änderung des Turnus bestehen; nicht eingeplante Einsätze des vorherigen Turnus entfallen erst nach ausdrücklicher Bestätigung. Bei wöchentlichen Regeln ist der Zeitraum Montag bis Sonntag, monatlich nach Kalendermonat, jährlich nach Kalenderjahr, 14-tägig ab der Woche des Startdatums. Die fälligen Karten werden bei geöffneter App aus den gespeicherten Regeln berechnet, nicht von einem Hintergrunddienst. Für die Aktualisierung ist keine Änderung des Firebase-Projekts oder der Firestore-Regeln erforderlich. Alle Mitarbeitergeräte sollten die aktuelle App-Version verwenden.

## Gebündelte Turnus-Einsätze

Die Wochenplanung zeigt zusammenpassende fällige Leistungen des gleichen Objekts als einen Einsatz, solange sich ihre Turnus-Zeiträume überschneiden. Beispiel: 3× Reinigung plus 3× Grünfläche ergeben drei gemeinsame Einsätze; bei 3× Reinigung plus 1× Grünfläche besteht einer der drei Einsätze aus beiden Leistungen. Die einzelnen Fälligkeiten behalten ihre ursprünglichen eindeutigen IDs und werden gemeinsam in einer Transaktion eingeplant. Dadurch werden keine Turnus-Leistungen übersprungen oder doppelt erzeugt.

- **Einplanen** oder auf einen Tag ziehen plant alle enthaltenen Leistungen gemeinsam; die Kalenderansichten zeigen einen Einsatz.
- **Leistungen öffnen** zeigt einzelne Status und Nachweise. Leistungen einzeln abhaken und speichern; erst wenn alle erledigt sind, erscheint der ganze Einsatz als erledigt.
- **Aufteilen** erlaubt bei noch nicht geplanten Einsätzen das separate Einplanen einer Leistung. In einem geplanten Bündel lässt sich eine offene Leistung über **Aufteilen** auf einen anderen Tag oder an einen anderen Mitarbeiter verschieben. Erledigte Leistungen bleiben am bisherigen Tag.
- Vorhandene Einzelaufträge und Erledigungsdaten werden nicht automatisch umgeschrieben. Leistungen nach Bedarf bleiben separat manuell planbar.
- Alle Geräte sollten die neue App-Version laden; ältere Versionen verstehen die Gruppierungsinformation nicht. Die bestehenden Firestore-Regeln unterstützen das zusätzliche optionale Gruppierungsfeld bereits. Ein Live-Test mit zwei Firebase-Konten bleibt erforderlich.
