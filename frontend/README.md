# Commit2Fit – Frontend

Web-App (mobile-first, läuft im Browser) für den Kalorien-Tracker, Software Engineering Project, FH Technikum Wien.
Reines HTML, CSS und JavaScript, kein Build-Schritt. Das Frontend spricht per REST/JSON mit dem Backend im Ordner `../backend`.

## Starten

1. Backend starten (Details in `../backend/README.md`):
   ```bash
   cd backend
   npm install
   npm run db:up
   npm run migrate
   npm run seed
   npm start
   ```
   Das Backend läuft dann auf `http://localhost:3000`.
2. Frontend öffnen:
   - VS Code mit der Erweiterung "Live Server": Rechtsklick auf `frontend/index.html` -> Open with Live Server, oder
   - `index.html` per Doppelklick im Browser öffnen.
3. Anmelden. Nach `npm run seed` gibt es das Konto `demo@commit2fit.test` mit dem Passwort `Demo1234!`. Eigene Konten legst du mit "Registrieren" an.

Die Adresse des Backends steht in `js/config.js`. Standard ist derselbe Rechner wie die Seite auf Port 3000. Für ein anderes Ziel, zum Beispiel ein Handy im selben WLAN, setzt du in der Browser-Konsole:
```js
localStorage.setItem('c2f-api', 'http://192.168.0.10:3000')
```

## Seiten

| Seite | Inhalt | Anforderung |
| --- | --- | --- |
| `login.html` | Anmelden und Registrieren | F11 |
| `heute.html` | Tagesbilanz, Makros, Mahlzeiten, Warnungen | F04, F06, F08 |
| `produkte.html` | Produktsuche, Produktdetails, Scan-Ablauf, neues Produkt | F01, F02, F03 |
| `verlauf.html` | Wochendiagramm, Tagesansicht, Durchschnitt | F05 |
| `fasten.html` | Fasten-Timer (16:8, 18:6, 20:4, Ramadan), letzte Fastenzeiten | F07, F11 |
| `profil.html` | Konto, Körperdaten, Tagesziel, Einheiten, Verbindung zum Backend | F06 |

`index.html` leitet auf `heute.html` weiter. Wer nicht angemeldet ist, landet automatisch auf `login.html`.

## Was kommt vom Backend, was ist lokal

| Funktion | Quelle | Endpunkt |
| --- | --- | --- |
| Registrieren, Anmelden | Backend | `POST /auth/register`, `POST /auth/login` |
| Produktsuche (Name, Marke), Seiten à 20 | Backend | `GET /products?search=&limit=&offset=` |
| Produkt per Barcode, sonst Suche in Open Food Facts | Backend | `GET /products/:barcode` (T055) |
| Neues Produkt speichern, Duplikat -> 409 | Backend | `POST /products` |
| Eintrag zum Tagebuch hinzufügen, löschen | Backend | `POST /intake`, `DELETE /intake/:id` (T094, T095) |
| Tag auf "Heute" und in der Tagesansicht | Backend | `GET /diary?date=` (T094) |
| Wochendiagramm, Durchschnitt, Warnungen im Verlauf | Backend | `GET /diary/totals?from=&to=` (T096) |
| Profil (Körperdaten) | Backend, Kopie lokal | `GET/PUT /profile` (T097, T102), 404 = noch kein Profil gespeichert |
| Fasten-Timer 16:8, 18:6, 20:4 starten, beenden, laufende Sitzung | Backend | `POST /fasting`, `POST /fasting/end`, `GET /fasting/active` (T114, T103) |
| Letzte Fastenzeiten | Backend | `GET /fasting?limit=` (T115) |
| Tagesziel, Warnungen berechnen | lokal (Browser) | rechnet aus dem Profil, siehe `js/state.js` |
| Einheiten (kcal/kJ usw.) | Backend, Kopie lokal | `GET/PUT /settings` (T121), **Endpunkt noch nicht im Backend** |
| Favoriten | Backend, Kopie lokal | `GET /favorites`, `PUT/DELETE /favorites/:productId` (T122), **noch nicht im Backend** |
| Zuletzt benutzte Produkte | Backend (aus dem Tagebuch), Kopie lokal | `GET /intake/recent?limit=` (T123), **noch nicht im Backend** |
| Ramadan-Einstellungen | lokal (Browser) | optional |

Das Tagebuch liegt auf dem Server und ist auf jedem Gerät mit demselben Konto gleich (F11). Während Daten geladen werden, zeigt die Seite "Wird geladen …". Ist der Server nicht erreichbar, erscheint eine Fehlermeldung mit "Erneut versuchen".

Das Profil wird lokal gespeichert und nach kurzer Pause (0,8 s) per `PUT /profile` an den Server geschickt. Ist auf dem Server noch kein Profil gespeichert (404), gelten die lokalen Werte, und die Profilseite sagt das. Die Umrechnung der Feldnamen steht in `api.js` (`profileToApi`, `profileFromApi`). Vom Server geladen wird das Profil nur auf der Profilseite; auf einem neuen Gerät rechnen die anderen Seiten bis dahin mit den Standardwerten.

Der Fasten-Timer (16:8, 18:6, 20:4) läuft auf dem Server: "Fasten starten" legt eine Sitzung an, "Fasten beenden" beendet sie. Auf jedem Gerät mit demselben Konto zeigt der Timer dieselbe Sitzung (F11). Beim Öffnen der Seite und beim Zurückkehren zum Tab wird die laufende Sitzung neu geholt. Läuft schon eine Sitzung auf einem anderen Gerät, kommt beim Start eine Meldung und der Timer zeigt danach diese Sitzung. Ist der Server nicht erreichbar, erscheint eine Fehlermeldung mit "Erneut versuchen" und die Knöpfe sind ausgeblendet. Unter dem Timer stehen die letzten fünf beendeten Fastenzeiten mit Dauer und "Ziel erreicht" oder "Ziel nicht erreicht".

Profil und Einheiten werden beim Öffnen von "Heute", "Verlauf" und "Produkte" vom Server geholt (T120, T121), damit Tagesziel und Anzeige auf jedem Gerät gleich sind. Ist der Server nicht erreichbar, rechnen die Seiten mit dem lokalen Stand.

### Einheiten, Favoriten und "Zuletzt benutzt" (T121-T123)

Das Frontend ist darauf vorbereitet, diese drei Dinge auf dem Server zu speichern. Das Backend hat dafür noch keine Endpunkte. Solange es auf den Pfad mit `404 {"error":"Not found"}` antwortet, bleibt alles lokal im `localStorage` und die Oberfläche zeigt keinen Fehler. Sobald die Endpunkte da sind, nutzt das Frontend sie ohne Änderung:

| Endpunkt | Antwort |
| --- | --- |
| `GET /favorites` | `{ "items": [Produkt, ...] }`, neueste zuerst; Produkt wie bei `GET /products` |
| `PUT /favorites/:productId` | `204`, wiederholbar; unbekanntes Produkt `404 {"error":"Product not found"}` |
| `DELETE /favorites/:productId` | `204`, wiederholbar |
| `GET /intake/recent?limit=10` | `{ "items": [Produkt, ...] }`: die zuletzt eingetragenen Produkte des Kontos, jedes nur einmal, neueste zuerst (aus `intake_logs`, keine eigene Tabelle nötig) |
| `GET /settings` | `{ "units": { "energy": "kcal"\|"kj", "weight": "kg"\|"lb", "height": "cm"\|"in", "mass": "g"\|"oz" } }`; `404` solange nichts gespeichert ist |
| `PUT /settings` | speichert und antwortet mit demselben Objekt |

Die Favoriten vom Server ersetzen die lokale Liste. Nur beim allerersten Abgleich werden lokale Favoriten, die auf dem Server fehlen, mit `PUT` hochgeladen und mit der Serverliste zusammengeführt (`favsUploaded` in `state.js`).

Lokale Daten (Ramadan-Einstellungen, Zwischenstand des Fasten-Timers und, bis das Backend die Endpunkte hat, Einheiten, Favoriten und "Zuletzt benutzt") liegen pro Konto im `localStorage` und sind auf einem zweiten Gerät nicht sichtbar.

### Einheiten (T101)

Auf der Profilseite lassen sich Energie (kcal oder kJ), Menge (g oder oz), Gewicht (kg oder lb) und Größe (cm oder in) umstellen. Alle Daten bleiben überall metrisch, auch auf dem Server: `POST /intake` bekommt Gramm, `PUT /profile` bekommt kg und cm, und kcal bleibt die Einheit der Nährwerte. Nur Anzeige und Eingabe wechseln (`js/units.js`). Eiweiß, Kohlenhydrate und Fett bleiben immer in Gramm. Beim Eintragen eines neuen Produkts gelten weiterhin kcal und g. Die Auswahl wird mit `PUT /settings` gespeichert, sobald das Backend den Endpunkt hat (siehe oben), bis dahin gilt sie pro Browser.

## Aufbau

```
frontend/
├── index.html, login.html, heute.html, produkte.html, verlauf.html, fasten.html, profil.html
├── css/style.css       Design-Tokens (hell/dunkel) und Komponenten
└── js/
    ├── util.js         Helfer (Datum, Zahlenformat, Icons)
    ├── config.js       Adresse des Backends
    ├── api.js          alle REST-Aufrufe (C2F.api.*), Token, deutsche Fehlertexte, Zugangsschutz
    ├── data.js         feste Werte und die Demo-Daten für den simulierten Scan
    ├── units.js        Einheiten (kcal/kJ, kg/lb, cm/in, g/oz): umrechnen, anzeigen, Auswahl speichern
    ├── fasting.js      Berechnung des Fasten-Timers und Umwandlung der Server-Sitzungen (ohne DOM, getestet)
    ├── state.js        lokaler Zustand, Tagebuch vom Server laden (loadDiary, loadTotals), Tagesziel (Mifflin-St Jeor), Warnlogik
    ├── ui.js           gemeinsame Bausteine (Toast, Warnboxen, Lade- und Fehleranzeige, Makro-Balken, Mahlzeitenliste)
    └── login.js, heute.js, produkte.js, verlauf.js, fasten.js, profil.js   je ein Skript pro Seite
```
Die Skripte teilen sich den Namensraum `window.C2F` und werden in dieser Reihenfolge geladen:
util, config, api, data, units, state, ui (auf der Fasten-Seite zusätzlich fasting), dann das Seitenskript. Nur `api.js` kennt URLs. Wenn das Backend neue Endpunkte bekommt,
kommt die Funktion dazu in `api.js`, und `state.js` ruft sie statt `localStorage` auf.

## Bekannte Grenzen

- **Scan:** Die Kamera ist nicht angebunden. "Barcode scannen" liefert Demo-Barcodes (`SIM_BC` in `js/data.js`), die Abfrage im Backend ist echt. Barcodes lassen sich auch eintippen. Die Nährwerte beim Scan sind Demo-Werte (`OCR`).
- **Nährwerte:** Das Backend speichert nur kcal, Eiweiß, Kohlenhydrate und Fett pro 100 g. Zucker, Salz und Portionsgrößen gibt es dort nicht, deshalb zeigt das Frontend nur Mengen in Gramm.
- **Barcode:** Der Barcode ist optional (T078). Wenn er angegeben wird, muss er aus 8 bis 14 Ziffern bestehen.
- **Tagebuch von früher:** Einträge, die ältere Versionen des Frontends nur im Browser gespeichert haben, werden nicht mehr angezeigt und nicht auf den Server übertragen.
- **Fasten:** Nur 16:8, 18:6 und 20:4 laufen über den Server. Der Ramadan-Zeitplan (erster und letzter Tag, Beginn und Ende) wird auf der Seite eingestellt und bleibt lokal in diesem Browser. Der Server kann Ramadan-Sitzungen speichern, das Frontend legt aber keine an.
- **Einheiten:** Die Fehlermeldungen des Servers zu Größe und Gewicht nennen immer cm und kg.
- **Schwellen:** Die Warnschwellen (zu hoch ab 115 %, zu niedrig unter 70 %) und die Makro-Verteilung sind ein Vorschlag und noch nicht mit dem PO abgestimmt.
- **Tests:** Die Skripte `util`, `config`, `api`, `data`, `units`, `state`, `ui` und `fasting` sind mit Unit-Tests abgedeckt (`npm test`, `npm run test:coverage` im Ordner `frontend`, 100 % Zeilen, Zweige und Funktionen). Die Seitenskripte (`heute.js`, `verlauf.js`, `produkte.js`, `profil.js` ...) sind nicht in den Unit-Tests enthalten und wurden im Browser geprüft, auch mit zwei Browsern am selben Konto (T098) und bei 360, 390 und 412 px Breite (T099).
