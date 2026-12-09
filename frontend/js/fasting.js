/* fasting.js – Berechnung des Fasten-Timers (F07) ohne DOM, damit sie getestet werden kann.
   Ramadan (T077, Feedback 20.11.2026): Fasten nur zwischen dem ersten und dem letzten Ramadan-Tag,
   jeweils von Beginn (Fajr) bis Ende (Maghrib). Vorher zählt der Timer bis zum ersten Fastentag herunter. */
(function () {
  'use strict';
  var C2F = window.C2F;
  var DAY = 864e5;

  /* Zeitpunkt (ms) eines Tages 'JJJJ-MM-TT' um 'HH:MM' Ortszeit */
  C2F.at = function (dayKey, hhmm) {
    var d = C2F.dateOf(dayKey), t = hhmm.split(':').map(Number);
    return new Date(d.getFullYear(), d.getMonth(), d.getDate(), t[0], t[1]).getTime();
  };

  /* Anzahl Kalendertage von a bis b ('JJJJ-MM-TT'); gerundet wegen Sommer-/Winterzeit */
  C2F.daysBetween = function (a, b) {
    return Math.round((C2F.dateOf(b) - C2F.dateOf(a)) / DAY);
  };

  function ramadan(F, now) {
    if (!(F.endDate >= F.startDate)) return { invalid: 'dates' };
    var today = C2F.dk(new Date(now));
    var a = C2F.at(today, F.from), b = C2F.at(today, F.to);
    if (!(b > a)) return { invalid: 'times' };

    var first = C2F.at(F.startDate, F.from), last = C2F.at(F.endDate, F.to);
    var days = C2F.daysBetween(F.startDate, F.endDate) + 1;
    if (now < first) return { phase: 'before', remain: first - now, start: first, days: days };
    if (now >= last) return { phase: 'after', end: last, days: days };

    var day = C2F.daysBetween(F.startDate, today) + 1;
    if (now >= a && now < b) {
      return { phase: 'fast', total: b - a, elapsed: now - a, remain: b - now, from: a, to: b, day: day, days: days };
    }
    var nextA = now < a ? a : a + DAY, prevB = now >= b ? b : b - DAY;
    return { phase: 'eat', total: nextA - prevB, elapsed: now - prevB, remain: nextA - now, nextA: nextA, day: day, days: days };
  }

  /* Zustand des Timers für die Einstellungen F (S.fast) zum Zeitpunkt now (ms).
     phase: idle | fast | done | eat | before | after; invalid: 'dates' | 'times' bei falschen Eingaben */
  C2F.fastState = function (F, now) {
    if (F.model === 'Ramadan') return ramadan(F, now);
    var total = C2F.MODELS[F.model] * 3600e3;
    if (!F.startTs) return { phase: 'idle', total: total };
    var el = now - F.startTs;
    if (el >= total) return { phase: 'done', total: total, elapsed: total, remain: 0, over: el - total };
    return { phase: 'fast', total: total, elapsed: el, remain: total - el, from: F.startTs, to: F.startTs + total };
  };

  /* ---------- Fasten-Sitzungen vom Server (T114, T115) ---------- */

  /* Die laufende Sitzung der API als Einstellung des Timers { model, startTs }, sonst null.
     Eine Ramadan-Sitzung bleibt außen vor: Ramadan wird auf der Seite lokal eingestellt. */
  C2F.fastFromSession = function (s) {
    if (!s || !s.active || !(C2F.MODELS[s.model] > 0)) return null;
    return { model: s.model, startTs: Date.parse(s.startedAt) };
  };

  /* Dauer als Text: '16 h 05 min' oder '45 min' */
  C2F.durationText = function (ms) {
    var min = Math.max(0, Math.floor(ms / 60000)), h = Math.floor(min / 60);
    return h > 0 ? h + ' h ' + C2F.pad(min % 60) + ' min' : min + ' min';
  };

  /* Beendete Intervall-Sitzungen der API für die Liste "Letzte Fastenzeiten".
     reached: das Ziel des Modells (16, 18 oder 20 Stunden) wurde erreicht */
  C2F.fastHistory = function (items) {
    return items.filter(function (s) { return !s.active && C2F.MODELS[s.model] > 0; }).map(function (s) {
      var start = Date.parse(s.startedAt), end = Date.parse(s.endedAt), goal = C2F.MODELS[s.model] * 3600e3;
      return { id: s.id, model: s.model, start: start, end: end, duration: end - start, reached: end - start >= goal };
    });
  };
})();
