/* api.js – alle Zugriffe auf das Backend (REST/JSON, Anmeldung mit JWT).
   Die Endpunkte stehen in backend/openapi.yaml (Swagger: /api-docs).
   Andere Dateien rufen nur C2F.api.* auf und kennen keine URLs. */
(function () {
  'use strict';
  var C2F = window.C2F;
  var TOKEN_KEY = 'c2f-token', USER_KEY = 'c2f-user';

  function read(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function write(k, v) {
    try { if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) {}
  }

  /* Fehlermeldungen des Backends (Englisch) auf Deutsch */
  var TEXT = {
    'Invalid email or password': 'E-Mail oder Passwort ist falsch.',
    'User already exists': 'Zu dieser E-Mail gibt es schon ein Konto.',
    'A valid email is required': 'Bitte eine gültige E-Mail-Adresse eingeben.',
    'Password must be at least 8 characters long': 'Das Passwort braucht mindestens 8 Zeichen.',
    'Authentication required': 'Bitte melde dich an.',
    'Authentication failed': 'Bitte melde dich an.',
    'Invalid or expired token': 'Deine Sitzung ist abgelaufen. Bitte melde dich neu an.',
    'Product not found': 'Produkt nicht gefunden.',
    'Product with this barcode already exists': 'Zu diesem Barcode gibt es schon ein Produkt.',
    'Entry not found': 'Dieser Eintrag existiert nicht mehr.',
    'amountG must be a positive number': 'Bitte eine Menge größer als 0 g eingeben.',
    'productId must be a positive integer': 'Das Produkt ist ungültig.',
    'meal must be one of: breakfast, lunch, dinner, snack': 'Bitte eine Mahlzeit auswählen.',
    'date must be a date in the format YYYY-MM-DD': 'Das Datum ist ungültig.',
    'from must be a date in the format YYYY-MM-DD': 'Das Datum ist ungültig.',
    'to must be a date in the format YYYY-MM-DD': 'Das Datum ist ungültig.',
    'Barcode must contain only digits and be 8-14 characters long': 'Der Barcode muss aus 8 bis 14 Ziffern bestehen.',
    'Product name is required': 'Bitte einen Produktnamen eingeben.',
    'age must be a whole number between 12 and 100': 'Das Alter muss eine ganze Zahl von 12 bis 100 sein.',
    'height must be a number between 120 and 230 (cm)': 'Die Größe muss zwischen 120 und 230 cm liegen.',
    'weight must be a number between 35 and 250 (kg)': 'Das Gewicht muss zwischen 35 und 250 kg liegen.',
    'A fasting session is already running': 'Es läuft schon ein Fasten-Timer, zum Beispiel auf einem anderen Gerät.',
    'No fasting session is running': 'Es läuft kein Fasten-Timer.',
    'model must be one of: 16:8, 18:6, 20:4, Ramadan': 'Bitte ein Fastenmodell auswählen.',
    'limit must be a whole number between 1 and 100': 'Die Anzahl muss eine ganze Zahl von 1 bis 100 sein.',
    'Internal server error': 'Der Server hat einen Fehler gemeldet. Bitte versuche es später noch einmal.'
  };
  var FIELD = { kcal: 'Energie', protein: 'Eiweiß', carbs: 'Kohlenhydrate', fat: 'Fett' };

  function translate(msg) {
    if (TEXT[msg]) return TEXT[msg];
    var m = /^(kcal|protein|carbs|fat) must be a non-negative number$/.exec(msg);
    if (m) return 'Bitte für ' + FIELD[m[1]] + ' eine Zahl ab 0 eingeben.';
    return msg;
  }
  function makeError(status, msg, data) {
    var e = new Error(msg);
    e.status = status;
    e.data = data || {};
    return e;
  }

  var api = C2F.api = {};
  api.token = function () { return read(TOKEN_KEY); };
  api.user = function () {
    try { return JSON.parse(read(USER_KEY) || 'null'); } catch (e) { return null; }
  };
  api.logout = function () {
    write(TOKEN_KEY, null);
    write(USER_KEY, null);
    location.replace('login.html');
  };
  function saveSession(res) {
    write(TOKEN_KEY, res.token);
    write(USER_KEY, JSON.stringify(res.user));
    return res.user;
  }

  function request(method, path, body, noAuth) {
    var headers = { Accept: 'application/json' };
    var token = api.token();
    if (token && !noAuth) headers.Authorization = 'Bearer ' + token;
    var init = { method: method, headers: headers };
    if (body !== undefined) {
      headers['Content-Type'] = 'application/json';
      init.body = JSON.stringify(body);
    }
    return fetch(C2F.API_BASE + path, init).then(function (res) {
      return res.text().then(function (txt) {
        var data = null;
        if (txt) { try { data = JSON.parse(txt); } catch (e) {} }
        if (res.ok) return data;
        if (res.status === 401 && !noAuth) {
          write(TOKEN_KEY, null);
          write(USER_KEY, null);
          location.replace('login.html?expired=1');
        }
        throw makeError(res.status, translate((data && data.error) || ('Fehler ' + res.status)), data);
      });
    }, function () {
      throw makeError(0, 'Der Server ist nicht erreichbar. Läuft das Backend (npm start im Ordner backend)? Adresse: ' + C2F.API_BASE);
    });
  }

  /* Anmeldung */
  api.login = function (email, password) {
    return request('POST', '/auth/login', { email: email, password: password }, true).then(saveSession);
  };
  api.register = function (email, password) {
    return request('POST', '/auth/register', { email: email, password: password }, true).then(saveSession);
  };
  api.me = function () { return request('GET', '/auth/me'); };
  api.health = function () { return request('GET', '/health', undefined, true); };

  /* Produkte */
  api.searchProducts = function (search, limit, offset) {
    var qs = 'limit=' + (limit || 20) + '&offset=' + (offset || 0);
    if (search) qs = 'search=' + encodeURIComponent(search) + '&' + qs;
    return request('GET', '/products?' + qs);
  };
  /* liefert das Produkt oder null, wenn der Barcode unbekannt ist */
  api.productByBarcode = function (barcode) {
    return request('GET', '/products/' + encodeURIComponent(barcode)).then(null, function (err) {
      if (err.status === 404) return null;
      throw err;
    });
  };
  /* T055: wie productByBarcode, aber mit den Werten, die Open Food Facts zu einem unvollständigen Produkt kennt.
     Antwort { product, suggestion }, beide können null sein; fehlende Werte in suggestion sind null */
  api.lookupBarcode = function (barcode) {
    return request('GET', '/products/' + encodeURIComponent(barcode)).then(function (p) {
      return { product: p, suggestion: null };
    }, function (err) {
      if (err.status === 404) return { product: null, suggestion: err.data.suggestion || null };
      throw err;
    });
  };
  api.createProduct = function (product) { return request('POST', '/products', product); };

  /* Tagebuch (T094-T096): Einträge anlegen und löschen, Tag und Summen je Tag laden.
     entry = { productId, amountG, meal: 'breakfast' | 'lunch' | 'dinner' | 'snack' } (POST /intake) */
  api.addIntake = function (entry) { return request('POST', '/intake', entry); };
  api.deleteIntake = function (id) { return request('DELETE', '/intake/' + encodeURIComponent(id)); };
  /* date: 'JJJJ-MM-TT'; Antwort { day, totals, meals: { breakfast: [...], ... } } */
  api.diary = function (date) { return request('GET', '/diary?date=' + encodeURIComponent(date)); };
  /* Summen je Tag von bis einschließlich; Tage ohne Einträge fehlen in der Antwort { from, to, days } */
  api.diaryTotals = function (from, to) {
    return request('GET', '/diary/totals?from=' + encodeURIComponent(from) + '&to=' + encodeURIComponent(to));
  };

  /* Fasten-Timer (T114, T115; Endpunkte T103). Sitzung der API:
     { id, model, startedAt, plannedEnd, endedAt, active, ... }. Es läuft höchstens eine Sitzung pro Konto. */
  api.startFasting = function (model) { return request('POST', '/fasting', { model: model }); };
  /* liefert die laufende Sitzung oder null, wenn keine läuft (404) */
  api.activeFasting = function () {
    return request('GET', '/fasting/active').then(null, function (err) {
      if (err.status === 404) return null;
      throw err;
    });
  };
  /* beendet die laufende Sitzung; liefert null, wenn keine mehr lief (zum Beispiel schon auf einem anderen Gerät beendet) */
  api.endFasting = function () {
    return request('POST', '/fasting/end', {}).then(null, function (err) {
      if (err.status === 404) return null;
      throw err;
    });
  };
  /* die letzten Sitzungen, neueste zuerst, einschließlich der laufenden; Antwort ist die Liste */
  api.fastingHistory = function (limit) {
    return request('GET', '/fasting?limit=' + encodeURIComponent(limit)).then(function (r) { return r.items; });
  };

  /* Favoriten, zuletzt benutzte Produkte und Einheiten auf dem Server (T120-T123), damit sie auf jedem Gerät gleich sind.
     Solange das Backend die Endpunkte noch nicht hat, antwortet es auf den Pfad mit 404 "Not found". Dann liefern die
     Funktionen null und die Oberfläche bleibt bei den lokalen Daten. Andere Fehler werden weitergegeben. */
  function routeMissing(err) {
    if (err.status === 404 && err.data.error === 'Not found') return null;
    throw err;
  }
  /* Favoriten des Kontos, neueste zuerst: Liste von Produkten */
  api.favorites = function () { return request('GET', '/favorites').then(function (r) { return r.items; }, routeMissing); };
  /* Favorit setzen oder entfernen (beides wiederholbar); liefert true, bei fehlendem Endpunkt null */
  api.addFavorite = function (productId) {
    return request('PUT', '/favorites/' + encodeURIComponent(productId)).then(function () { return true; }, routeMissing);
  };
  api.removeFavorite = function (productId) {
    return request('DELETE', '/favorites/' + encodeURIComponent(productId)).then(function () { return true; }, routeMissing);
  };
  /* die zuletzt zum Tagebuch hinzugefügten Produkte, jedes nur einmal, neueste zuerst: Liste von Produkten */
  api.recentProducts = function (limit) {
    return request('GET', '/intake/recent?limit=' + encodeURIComponent(limit)).then(function (r) { return r.items; }, routeMissing);
  };
  /* Einstellungen { units: { energy, weight, height, mass } }; 404 = noch nichts gespeichert oder kein Endpunkt: null */
  function settingsMissing(err) {
    if (err.status === 404) return null;
    throw err;
  }
  api.getSettings = function () { return request('GET', '/settings').then(null, settingsMissing); };
  api.saveSettings = function (settings) { return request('PUT', '/settings', settings).then(null, settingsMissing); };

  /* Profil (T097, Endpunkt T102). GET /profile antwortet 404, solange noch kein Profil gespeichert ist:
     Dann liefert getProfile null und die Oberfläche arbeitet mit den lokalen Daten. */
  var SEX_OUT = { m: 'male', w: 'female' }, SEX_IN = { male: 'm', female: 'w' };
  var GOAL_OUT = { abnehmen: 'lose', halten: 'maintain', zunehmen: 'gain' }, GOAL_IN = { lose: 'abnehmen', maintain: 'halten', gain: 'zunehmen' };
  C2F.profileToApi = function (p) {
    return { sex: SEX_OUT[p.sex], age: p.age, height: p.h, weight: p.w, activityLevel: p.act, goal: GOAL_OUT[p.goal] };
  };
  /* Nur bekannte Werte übernehmen; was fehlt oder unbekannt ist, bleibt im Ergebnis weg */
  function finite(v) { return typeof v === 'number' && isFinite(v); }
  C2F.profileFromApi = function (a) {
    var out = {};
    if (SEX_IN[a.sex]) out.sex = SEX_IN[a.sex];
    if (GOAL_IN[a.goal]) out.goal = GOAL_IN[a.goal];
    if (finite(a.age)) out.age = a.age;
    if (finite(a.height)) out.h = a.height;
    if (finite(a.weight)) out.w = a.weight;
    if ([0, 1, 2, 3].indexOf(a.activityLevel) >= 0) out.act = a.activityLevel;
    return out;
  };
  function profileAnswer(res) { return res ? C2F.profileFromApi(res) : null; }
  function profileMissing(err) {
    if (err.status === 404) return null;
    throw err;
  }
  api.getProfile = function () { return request('GET', '/profile').then(profileAnswer, profileMissing); };
  api.saveProfile = function (profile) {
    return request('PUT', '/profile', C2F.profileToApi(profile)).then(profileAnswer, profileMissing);
  };

  /* Produkt aus der API in die Form, die die Oberfläche benutzt */
  C2F.mapProduct = function (p) {
    return {
      id: p.id,
      bc: p.barcode || '',
      name: p.name,
      brand: p.brand || '',
      k: Number(p.kcal),
      p: Number(p.protein),
      c: Number(p.carbs),
      f: Number(p.fat)
    };
  };

  /* Zugangsschutz: alle Seiten außer login.html brauchen eine Anmeldung */
  C2F.onLoginPage = /login\.html$/.test(location.pathname);
  if (!C2F.onLoginPage && !api.token()) {
    C2F.halt = true;
    location.replace('login.html');
  }
})();
