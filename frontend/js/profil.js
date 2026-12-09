/* profil.js – Seite "Profil" (profil.html): Konto, Körperdaten, berechnetes Tagesziel (F06), Verbindung zum Backend.
   Das Profil wird über GET/PUT /profile mit dem Server abgeglichen (T097). Solange auf dem Server
   noch kein Profil gespeichert ist (404) oder er nicht erreichbar ist, gilt der lokale Stand im Browser. */
(function () {
  'use strict';
  if (window.C2F && window.C2F.halt) return;
  var C2F = window.C2F, $ = C2F.$, fmt = C2F.fmt, S = C2F.S, api = C2F.api, saveTimer = null;
  var LOCAL_ONLY = 'Auf dem Server ist noch kein Profil gespeichert. Es wird gespeichert, sobald du etwas änderst.';

  function sync(msg) { $('#profSync').textContent = msg; }
  function pushProfile() {
    sync('Wird gespeichert …');
    api.saveProfile(S.profile).then(function (saved) {
      sync(saved ? 'Profil auf dem Server gespeichert.' : LOCAL_ONLY);
    }, function (err) {
      sync('Nicht auf dem Server gespeichert: ' + err.message + ' Der Stand bleibt in diesem Browser erhalten.');
    });
  }

  /* Größe und Gewicht werden in der gewählten Einheit gezeigt und eingegeben (cm/in, kg/lb), gespeichert wird metrisch (T101) */
  var BODY = { h: { kind: 'height', min: 120, max: 230 }, w: { kind: 'weight', min: 35, max: 250 } };
  function fill() {
    document.querySelectorAll('[data-pr]').forEach(function (el) {
      var b = BODY[el.dataset.pr];
      if (!b) { el.value = String(S.profile[el.dataset.pr]); return; }
      el.min = Math.ceil(C2F.toUnit(b.kind, b.min));
      el.max = Math.floor(C2F.toUnit(b.kind, b.max));
      el.value = String(C2F.inputVal(b.kind, S.profile[el.dataset.pr]));
    });
    document.querySelectorAll('[data-unit-pick]').forEach(function (el) { el.value = S.units[el.dataset.unitPick]; });
    C2F.applyUnits();
  }
  function drawTargets() {
    var tg = C2F.targets();
    $('#tgKcal').textContent = C2F.val('energy', tg.k);
    $('#tgBmr').textContent = C2F.valU('energy', tg.bmr);
    $('#tgTdee').textContent = C2F.valU('energy', tg.tdee);
    $('#tgP').textContent = fmt(tg.p) + ' g';
    $('#tgC').textContent = fmt(tg.c) + ' g';
    $('#tgF').textContent = fmt(tg.f) + ' g';
  }

  /* Einheiten wechseln: nur Anzeige und Eingabe ändern sich, die Werte bleiben gleich */
  document.addEventListener('change', function (e) {
    var kind = e.target.dataset.unitPick;
    if (!kind || !C2F.setUnit(kind, e.target.value)) return;
    fill();
    drawTargets();
    C2F.saveSettings().then(null, function (err) {
      C2F.toast('Einheiten nicht auf dem Server gespeichert: ' + err.message);
    });
  });
  document.addEventListener('input', function (e) {
    var t = e.target, k = t.dataset.pr;
    if (!k) return;
    var pr = S.profile;
    if (k === 'sex' || k === 'goal') pr[k] = t.value;
    else if (k === 'act') pr.act = Number(t.value);
    else {
      var n = parseFloat(t.value), b = BODY[k];
      if (isFinite(n)) pr[k] = b ? Math.round(C2F.fromUnit(b.kind, n) * 10) / 10 : n;
    }
    C2F.save();
    drawTargets();
    clearTimeout(saveTimer);
    saveTimer = setTimeout(pushProfile, 800);
  });
  $('#resetBtn').addEventListener('click', function () {
    C2F.resetState();
    fill();
    drawTargets();
    C2F.toast('Lokale Daten gelöscht.');
  });
  $('#logoutBtn').addEventListener('click', function () { api.logout(); });

  /* Konto und Verbindung */
  var u = api.user();
  $('#acctMail').textContent = u ? u.email : '–';
  $('#connUrl').textContent = C2F.API_BASE;
  $('#connState').textContent = 'wird geprüft …';
  api.health().then(function () {
    $('#connState').textContent = 'erreichbar';
  }, function () {
    $('#connState').textContent = 'nicht erreichbar';
  });

  /* Profil vom Server holen: ein vorhandenes Profil gilt auf jedem Gerät und ersetzt den lokalen Stand */
  sync('Profil wird geladen …');
  C2F.loadProfile().then(function (remote) {
    if (!remote) return sync(LOCAL_ONLY);
    fill();
    drawTargets();
    sync('Profil vom Server geladen.');
  }, function (err) {
    sync('Profil konnte nicht geladen werden: ' + err.message + ' Es gilt der Stand in diesem Browser.');
  });

  /* Einheiten vom Server holen (gelten auf jedem Gerät) */
  C2F.refreshSettings().then(function () { fill(); drawTargets(); });

  fill();
  drawTargets();
  C2F.showFlash();
})();
