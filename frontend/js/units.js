/* units.js – Einheiten (T101): Energie kcal/kJ, Gewicht kg/lb, Größe cm/in, Mengen g/oz.
   Alle Daten bleiben überall metrisch (kcal, kg, cm, g), auch auf dem Server. Nur die Anzeige und die Eingabe
   wechseln. Die Auswahl steht in S.units und gilt pro Browser (das Backend hat dafür keinen Endpunkt).
   Nährwerte (Eiweiß, Kohlenhydrate, Fett) bleiben immer in Gramm, so wie auf den Packungen. */
(function () {
  'use strict';
  var C2F = window.C2F;

  /* l = Kürzel, f = Anzeigeeinheit je metrischer Einheit, d = Nachkommastellen der Anzeige und der Eingabefelder.
     Mengen zusätzlich: min/step für das Eingabefeld, chips = Schnellauswahl, start = Vorgabe (in der Anzeigeeinheit). */
  C2F.UNITS = {
    energy: { kcal: { l: 'kcal', f: 1, d: 0 }, kj: { l: 'kJ', f: 4.184, d: 0 } },
    weight: { kg: { l: 'kg', f: 1, d: 1 }, lb: { l: 'lb', f: 2.20462, d: 1 } },
    height: { cm: { l: 'cm', f: 1, d: 1 }, 'in': { l: 'in', f: 1 / 2.54, d: 1 } },
    mass: {
      g: { l: 'g', f: 1, d: 0, min: 1, step: 5, chips: [50, 100, 150, 200], start: 100 },
      oz: { l: 'oz', f: 1 / 28.3495, d: 1, min: 0.1, step: 0.5, chips: [2, 4, 6, 8], start: 4 }
    }
  };
  C2F.DEFAULT_UNITS = { energy: 'kcal', weight: 'kg', height: 'cm', mass: 'g' };

  /* Die gewählte Einheit einer Art ('energy', 'weight', 'height', 'mass'); ein unbekannter Wert im
     gespeicherten Stand fällt auf die metrische Einheit zurück */
  C2F.unit = function (kind) {
    return C2F.UNITS[kind][C2F.S.units[kind]] || C2F.UNITS[kind][C2F.DEFAULT_UNITS[kind]];
  };
  /* Auswahl speichern; liefert false bei einer unbekannten Einheit */
  C2F.setUnit = function (kind, key) {
    if (!C2F.UNITS[kind] || !C2F.UNITS[kind][key]) return false;
    C2F.S.units[kind] = key;
    C2F.save();
    return true;
  };

  /* metrisch -> gewählte Einheit und zurück */
  C2F.toUnit = function (kind, v) { return v * C2F.unit(kind).f; };
  C2F.fromUnit = function (kind, v) { return v / C2F.unit(kind).f; };
  /* Anzeige: Zahl (500 kcal in kJ: '2.092') und Zahl mit Kürzel ('2.092 kJ') */
  C2F.val = function (kind, v) { return C2F.fmt(C2F.toUnit(kind, v), C2F.unit(kind).d); };
  C2F.valU = function (kind, v) { return C2F.val(kind, v) + ' ' + C2F.unit(kind).l; };
  /* Wert für ein Eingabefeld: gerundet auf die Stellen der Einheit, ohne Tausenderpunkt ('70.9') */
  C2F.inputVal = function (kind, v) { return Number(C2F.toUnit(kind, v).toFixed(C2F.unit(kind).d)); };
})();
