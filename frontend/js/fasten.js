/* fasten.js – Seite "Fasten" (fasten.html): Timer für 16:8, 18:6, 20:4 und Ramadan (F07).
   Die Berechnung steht in fasting.js (C2F.fastState), hier nur die Anzeige.
   Die laufende Sitzung von 16:8, 18:6 und 20:4 liegt auf dem Server (T114, GET/POST /fasting), damit der Timer
   auf jedem Gerät gleich ist. Die Ramadan-Einstellungen bleiben lokal in diesem Browser. */
(function () {
  'use strict';
  if (window.C2F && window.C2F.halt) return;
  var C2F = window.C2F, $ = C2F.$, S = C2F.S, api = C2F.api, pad = C2F.pad, MODELS = C2F.MODELS;
  var lastPhase = null, RING = 552.92, synced = false, syncId = 0, histId = 0;

  function hms(ms) {
    var s = Math.max(0, Math.floor(ms / 1000));
    return pad(Math.floor(s / 3600)) + ':' + pad(Math.floor(s % 3600 / 60)) + ':' + pad(s % 60);
  }
  function clock(ts) { return new Date(ts).toLocaleTimeString('de-AT', { hour: '2-digit', minute: '2-digit' }); }
  function date(ts) { return new Date(ts).toLocaleDateString('de-AT', { day: 'numeric', month: 'long', year: 'numeric' }); }
  function shortDate(ts) { return new Date(ts).toLocaleDateString('de-AT', { weekday: 'short', day: 'numeric', month: 'short' }); }

  function setupStatic() {
    var F = S.fast, running = !!F.startTs;
    document.querySelectorAll('#models [data-m]').forEach(function (b) {
      b.setAttribute('aria-pressed', String(b.dataset.m === F.model));
      b.disabled = !!running && b.dataset.m !== F.model;
    });
    $('#fDesc').textContent = F.model === 'Ramadan'
      ? 'Fasten von Sonnenaufgang bis Sonnenuntergang, vom ersten bis zum letzten Ramadan-Tag. Trage die Daten und Zeiten für deinen Ort ein. Vorgabe: Ramadan 2027 (voraussichtlich).'
      : MODELS[F.model] + ' Stunden fasten, ' + (24 - MODELS[F.model]) + ' Stunden essen.';
    $('#times').hidden = F.model !== 'Ramadan';
    $('#rs').value = F.startDate;
    $('#re').value = F.endDate;
    $('#rf').value = F.from;
    $('#rt').value = F.to;
    lastPhase = null;
    update();
  }

  function update() {
    var F = S.fast, st = C2F.fastState(F, Date.now()), frac = 0, col = 'var(--accent)', label = '', time = '', sub = '';
    var dayInfo = st.day ? 'Tag ' + st.day + ' von ' + st.days + ' · ' : '';
    if (st.invalid === 'dates') { label = 'Daten prüfen'; time = '--:--:--'; sub = 'Der letzte Ramadan-Tag darf nicht vor dem ersten liegen.'; }
    else if (st.invalid) { label = 'Zeiten prüfen'; time = '--:--:--'; sub = 'Das Ende muss nach dem Beginn liegen.'; }
    else if (st.phase === 'idle') { label = 'Bereit'; time = hms(st.total); sub = F.model + ': ' + MODELS[F.model] + ' Stunden fasten'; }
    else if (st.phase === 'before') {
      label = 'Ramadan beginnt in';
      time = st.remain >= 864e5 ? Math.floor(st.remain / 864e5) + ' Tagen' : hms(st.remain);
      sub = 'Erster Fastentag ' + date(st.start) + ', ab ' + clock(st.start) + ' Uhr · ' + st.days + ' Tage';
    }
    else if (st.phase === 'after') { frac = 1; col = 'var(--good)'; label = 'Ramadan beendet'; time = st.days + ' Tage'; sub = 'Letzter Fastentag war der ' + date(st.end) + '.'; }
    else if (st.phase === 'fast') { frac = st.elapsed / st.total; label = 'Noch bis zum Ende'; time = hms(st.remain); sub = dayInfo + 'Seit ' + clock(st.from) + ' Uhr · Ende ' + clock(st.to) + ' Uhr'; }
    else if (st.phase === 'eat') { frac = st.elapsed / st.total; col = 'var(--c)'; label = 'Essensfenster'; time = hms(st.remain); sub = dayInfo + 'Nächstes Fasten um ' + clock(st.nextA) + ' Uhr'; }
    else { frac = 1; col = 'var(--good)'; label = 'Ziel erreicht'; time = '+' + hms(st.over); sub = MODELS[F.model] + ' Stunden geschafft'; }

    var ring = $('#fRing');
    ring.style.stroke = col;
    ring.setAttribute('stroke-dasharray', (Math.min(1, frac) * RING) + ' ' + RING);
    $('#fLabel').textContent = label;
    $('#fTime').textContent = time;
    $('#fSub').textContent = sub;

    var key = st.invalid ? 'invalid' : st.phase;
    if (key !== lastPhase) {
      lastPhase = key;
      var timer = F.model !== 'Ramadan';
      $('#bStart').hidden = !(synced && timer && key === 'idle');
      var stop = $('#bStop');
      stop.hidden = !(synced && timer && (key === 'fast' || key === 'done'));
      stop.textContent = key === 'done' ? 'Neu starten' : 'Fasten beenden';
      stop.className = key === 'done' ? 'btn primary block' : 'btn block';
    }
  }

  $('#models').addEventListener('click', function (e) {
    var b = e.target.closest('[data-m]');
    if (!b || b.disabled) return;
    S.fast.model = b.dataset.m; C2F.save(); setupStatic();
  });

  /* ---------- Sitzung auf dem Server ---------- */

  /* Zustand des Timers aus der laufenden Sitzung (oder ohne Sitzung: keine läuft) übernehmen */
  function applySession(session) {
    var f = C2F.fastFromSession(session);
    if (f) { S.fast.model = f.model; S.fast.startTs = f.startTs; } else { S.fast.startTs = null; }
    C2F.save();
    setupStatic();
  }

  /* Laufende Sitzung vom Server holen (GET /fasting/active); eine ältere Antwort wird verworfen */
  function sync() {
    var my = ++syncId;
    if (!synced) $('#fAlert').innerHTML = C2F.loadingHTML();
    api.activeFasting().then(function (session) {
      if (my !== syncId) return;
      synced = true;
      $('#fAlert').innerHTML = '';
      applySession(session);
      loadHistory();
    }, function (err) {
      if (my !== syncId) return;
      synced = false;
      $('#fAlert').innerHTML = C2F.errorHTML(err.message);
      setupStatic();
    });
  }

  /* Liste "Letzte Fastenzeiten" (T115): die fünf letzten beendeten Sitzungen */
  function loadHistory() {
    var my = ++histId, box = $('#fHistBox'), list = $('#fHist');
    api.fastingHistory(10).then(function (items) {
      if (my !== histId) return;
      var rows = C2F.fastHistory(items).slice(0, 5);
      box.hidden = false;
      list.innerHTML = rows.length ? rows.map(function (r) {
        var sameDay = shortDate(r.start) === shortDate(r.end);
        return '<div class="fh"><div><b>' + C2F.esc(r.model) + '</b><small>' + shortDate(r.start) + ', ' + clock(r.start) + ' – ' + (sameDay ? '' : shortDate(r.end) + ', ') + clock(r.end) +
          ' Uhr · ' + (r.reached ? 'Ziel erreicht' : 'Ziel nicht erreicht') + '</small></div>' +
          '<span class="pill ' + (r.reached ? 'ok' : 'low') + '">' + C2F.durationText(r.duration) + '</span></div>';
      }).join('') : '<p class="empty">Noch keine beendete Fastenzeit.</p>';
    }, function () {
      if (my !== histId) return;
      box.hidden = false;
      list.innerHTML = '<p class="empty">Der Verlauf konnte nicht geladen werden.</p>';
    });
  }

  /* Fasten starten: POST /fasting. Läuft schon eine Sitzung (zum Beispiel auf einem anderen Gerät), kommt eine
     Fehlermeldung und der Timer zeigt danach die laufende Sitzung. */
  $('#bStart').addEventListener('click', function () {
    var b = this;
    b.disabled = true;
    api.startFasting(S.fast.model).then(applySession, function (err) {
      C2F.toast(err.message);
      sync();
    }).then(function () { b.disabled = false; });
  });
  /* Fasten beenden: POST /fasting/end (auch wenn die Sitzung schon woanders beendet wurde) */
  $('#bStop').addEventListener('click', function () {
    var b = this;
    b.disabled = true;
    api.endFasting().then(function () {
      applySession(null);
      loadHistory();
    }, function (err) {
      C2F.toast(err.message);
      sync();
    }).then(function () { b.disabled = false; });
  });
  C2F.bindRetry($('#fAlert'), sync);
  /* Beim Zurückkehren zur Seite (zum Beispiel vom anderen Gerät) den Stand neu holen */
  document.addEventListener('visibilitychange', function () { if (!document.hidden) sync(); });

  /* Eingaben Ramadan: Daten (rs, re) und Uhrzeiten (rf, rt) */
  var FIELDS = { rs: ['startDate', /^\d{4}-\d{2}-\d{2}$/], re: ['endDate', /^\d{4}-\d{2}-\d{2}$/], rf: ['from', /^\d\d:\d\d$/], rt: ['to', /^\d\d:\d\d$/] };
  Object.keys(FIELDS).forEach(function (id) {
    $('#' + id).addEventListener('input', function (e) {
      if (FIELDS[id][1].test(e.target.value)) { S.fast[FIELDS[id][0]] = e.target.value; C2F.save(); lastPhase = null; update(); }
    });
  });

  setupStatic();
  setInterval(update, 1000);
  sync();
  C2F.showFlash();
})();
