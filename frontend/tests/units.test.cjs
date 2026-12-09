// T101: units (units.js): kcal/kJ, kg/lb, cm/in, g/oz. The data stays metric, only display and input change.
const test = require("node:test");
const assert = require("node:assert/strict");
const { load } = require("./helpers.cjs");

const SCRIPTS = ["util.js", "config.js", "api.js", "data.js", "units.js", "state.js"];
const USER = { "c2f-token": "t", "c2f-user": JSON.stringify({ id: 7 }) };
const KEY = "commit2fit-v2-7";

function setup(units) {
  const storage = { ...USER };
  if (units !== undefined) storage[KEY] = JSON.stringify({ profile: {}, fast: {}, units });
  return load(SCRIPTS, { storage });
}
const near = (actual, expected, eps = 1e-6) => assert.ok(Math.abs(actual - expected) < eps, `${actual} is not ${expected}`);

test("by default all values are shown metric", () => {
  const { C2F } = setup();
  assert.deepEqual(C2F.S.units, { energy: "kcal", weight: "kg", height: "cm", mass: "g" });
  assert.equal(C2F.unit("energy").l, "kcal");
  assert.equal(C2F.valU("energy", 2000), "2.000 kcal");
  assert.equal(C2F.val("mass", 150), "150");
  assert.equal(C2F.valU("mass", 150), "150 g");
});

test("energy: kJ shows 4.184 times the kcal value", () => {
  const { C2F } = setup({ energy: "kj" });
  near(C2F.toUnit("energy", 500), 2092);
  assert.equal(C2F.valU("energy", 500), "2.092 kJ");
  near(C2F.fromUnit("energy", 2092), 500);
});

test("weight: pounds", () => {
  const { C2F } = setup({ weight: "lb" });
  near(C2F.toUnit("weight", 75), 165.3465);
  near(C2F.fromUnit("weight", 165.3465), 75);
  assert.equal(C2F.inputVal("weight", 75), 165.3);
  assert.equal(C2F.unit("weight").l, "lb");
});

test("height: inches, and the round trip of the input value stays exact", () => {
  const { C2F } = setup({ height: "in" });
  assert.equal(C2F.inputVal("height", 177.8), 70);
  near(C2F.fromUnit("height", 70), 177.8);
  assert.equal(C2F.unit("height").l, "in");
});

test("amount: ounces for the input, grams in the data; chips and start value fit the unit", () => {
  const { C2F } = setup({ mass: "oz" });
  near(C2F.fromUnit("mass", 4), 113.398, 1e-3);
  assert.equal(C2F.valU("mass", 100), "3,5 oz");
  assert.deepEqual(C2F.unit("mass").chips, [2, 4, 6, 8]);
  assert.equal(C2F.unit("mass").start, 4);
  assert.equal(C2F.unit("mass").min, 0.1);
  assert.deepEqual(setup().C2F.unit("mass").chips, [50, 100, 150, 200]);
});

test("inputVal rounds to the digits of the unit and has no thousands separator", () => {
  const { C2F } = setup();
  assert.equal(C2F.inputVal("height", 180), 180);
  assert.equal(C2F.inputVal("height", 180.04), 180);
  assert.equal(C2F.inputVal("weight", 74.84), 74.8);
});

test("an unknown saved unit falls back to the metric unit", () => {
  const { C2F } = setup({ energy: "btu", weight: null });
  assert.equal(C2F.unit("energy").l, "kcal");
  assert.equal(C2F.unit("weight").l, "kg");
  assert.equal(C2F.unit("height").l, "cm");
});

test("setUnit saves a known unit and refuses unknown kinds and units", () => {
  const { C2F, storage } = setup();
  assert.equal(C2F.setUnit("energy", "kj"), true);
  assert.equal(C2F.S.units.energy, "kj");
  assert.equal(JSON.parse(storage.data.get(KEY)).units.energy, "kj");

  assert.equal(C2F.setUnit("energy", "btu"), false);
  assert.equal(C2F.setUnit("speed", "kmh"), false);
  assert.equal(C2F.S.units.energy, "kj");
});
