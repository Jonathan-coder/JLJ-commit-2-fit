// T083: public functions of state.js (local state, nutrition, daily target, warnings)
const test = require("node:test");
const assert = require("node:assert/strict");
const { load, reply } = require("./helpers.cjs");

const SCRIPTS = ["util.js", "config.js", "api.js", "data.js", "units.js", "state.js"];
const USER = { "c2f-token": "t", "c2f-user": JSON.stringify({ id: 7 }) };
const KEY = "commit2fit-v2-7";
const yogurt = { id: 1, name: "Yogurt", k: 60, p: 10, c: 4, f: 2 };

function withState(saved, options = {}) {
  const storage = { ...USER };
  if (saved !== undefined) storage[KEY] = typeof saved === "string" ? saved : JSON.stringify(saved);
  return load(SCRIPTS, { storage, ...options });
}

/* ---------- loading and saving ---------- */

test("without saved state the defaults are used (incl. Ramadan dates)", () => {
  const { C2F } = withState();
  assert.equal(C2F.S.profile.goal, "halten");
  assert.deepEqual(C2F.S.fast, { model: "16:8", startTs: null, from: "05:30", to: "18:00", startDate: "2027-02-08", endDate: "2027-03-09" });
  assert.deepEqual(C2F.S.recent, []);
  assert.equal(C2F.S.ue, undefined);
});

test("saved state is loaded and an old fast setting gets the new Ramadan fields", () => {
  const saved = { profile: { sex: "w", age: 30, h: 165, w: 60, act: 2, goal: "abnehmen" }, favs: [yogurt], fast: { model: "Ramadan", startTs: null, from: "05:00", to: "17:00" }, ue: [] };
  const { C2F } = withState(saved);
  assert.equal(C2F.S.profile.sex, "w");
  assert.deepEqual(C2F.S.favs, [yogurt]);
  assert.equal(C2F.S.fast.from, "05:00");
  assert.equal(C2F.S.fast.startDate, "2027-02-08");
});

test("broken JSON or state without profile falls back to the defaults", () => {
  assert.equal(withState("{broken").C2F.S.profile.goal, "halten");
  assert.equal(withState({ fast: {} }).C2F.S.profile.goal, "halten");
});

test("the state is stored per account, anonymous without login", () => {
  const { C2F, storage } = load(SCRIPTS, { location: { pathname: "/login.html" } });
  C2F.save();
  assert.ok(storage.data.has("commit2fit-v2-anon"));
});

test("save writes the state and ignores a blocked localStorage", () => {
  const { C2F, storage } = withState();
  C2F.S.profile.age = 40;
  C2F.save();
  assert.equal(JSON.parse(storage.data.get(KEY)).profile.age, 40);

  const blocked = load(SCRIPTS, { brokenStorage: true, location: { pathname: "/login.html" } });
  assert.doesNotThrow(() => blocked.C2F.save());
});

test("resetState restores the defaults and saves them", () => {
  const { C2F, storage } = withState({ profile: { age: 50 }, fast: {}, recent: [yogurt], extra: true });
  C2F.resetState();
  assert.equal(C2F.S.profile.age, 22);
  assert.equal(C2F.S.extra, undefined);
  assert.deepEqual(JSON.parse(storage.data.get(KEY)).recent, []);
});

/* ---------- nutrition ---------- */

test("nutP scales values per 100 g", () => {
  const { C2F } = withState();
  assert.deepEqual(C2F.nutP(yogurt, 50), { k: 30, p: 5, c: 2, f: 1 });
  assert.deepEqual(C2F.nutP(yogurt, 150), { k: 90, p: 15, c: 6, f: 3 });
});

test("rememberRecent puts the product first, without duplicates, and keeps at most 10", () => {
  const { C2F, storage } = withState();
  const product = (id) => ({ id, name: "P" + id, k: 1, p: 1, c: 1, f: 1 });
  for (let id = 1; id <= 12; id += 1) C2F.rememberRecent(product(id));
  assert.deepEqual(C2F.S.recent.map((p) => p.id), [12, 11, 10, 9, 8, 7, 6, 5, 4, 3]);

  C2F.rememberRecent(product(5));
  assert.deepEqual(C2F.S.recent.map((p) => p.id), [5, 12, 11, 10, 9, 8, 7, 6, 4, 3]);
  assert.deepEqual(JSON.parse(storage.data.get(KEY)).recent.map((p) => p.id), [5, 12, 11, 10, 9, 8, 7, 6, 4, 3]);
});

/* ---------- diary from the server (T094, T096) ---------- */

const apiEntry = (id, meal, amountG, name, kcal) => ({
  id, productId: 1, productName: name, brand: null, meal, amountG, consumedAt: "2026-11-20T07:30:00.000Z", day: "2026-11-20",
  kcal, protein: 10, carbs: 4.5, fat: 2,
});

test("zeroTotals returns a new object with zeros every time", () => {
  const { C2F } = withState();
  assert.deepEqual(C2F.zeroTotals(), { k: 0, p: 0, c: 0, f: 0 });
  assert.notEqual(C2F.zeroTotals(), C2F.zeroTotals());
});

test("totalsFromApi renames kcal, protein, carbs and fat", () => {
  const { C2F } = withState();
  assert.deepEqual(C2F.totalsFromApi({ day: "2026-11-20", entries: 2, kcal: 300, protein: 20, carbs: 30, fat: 10 }), { k: 300, p: 20, c: 30, f: 10 });
});

test("entryFromApi maps the meal name to its index and keeps the nutrients calculated by the server", () => {
  const { C2F } = withState();
  assert.deepEqual(C2F.entryFromApi(apiEntry(9, "dinner", 150, "Reis", 195)), { id: 9, day: "2026-11-20", m: 2, g: 150, name: "Reis", n: { k: 195, p: 10, c: 4.5, f: 2 } });
  assert.equal(C2F.entryFromApi(apiEntry(1, "breakfast", 1, "x", 1)).m, 0);
  assert.equal(C2F.entryFromApi(apiEntry(1, "lunch", 1, "x", 1)).m, 1);
  assert.equal(C2F.entryFromApi(apiEntry(1, "snack", 1, "x", 1)).m, 3);
});

test("diaryFromApi flattens the meals in the order of the day and converts the totals", () => {
  const { C2F } = withState();
  const diary = {
    day: "2026-11-20",
    totals: { day: "2026-11-20", entries: 3, kcal: 400, protein: 30, carbs: 40, fat: 12 },
    meals: {
      breakfast: [apiEntry(1, "breakfast", 100, "Müsli", 150)],
      lunch: [],
      dinner: [apiEntry(2, "dinner", 200, "Reis", 200), apiEntry(3, "dinner", 50, "Brot", 50)],
      snack: [],
    },
  };
  const result = C2F.diaryFromApi(diary);
  assert.equal(result.day, "2026-11-20");
  assert.deepEqual(result.totals, { k: 400, p: 30, c: 40, f: 12 });
  assert.deepEqual(result.entries.map((e) => [e.id, e.m, e.name]), [[1, 0, "Müsli"], [2, 2, "Reis"], [3, 2, "Brot"]]);
});

test("loadDiary asks GET /diary for the day and converts the answer; errors are passed on", async () => {
  const empty = { day: "2026-11-20", totals: { kcal: 0, protein: 0, carbs: 0, fat: 0 }, meals: { breakfast: [], lunch: [], dinner: [], snack: [] } };
  const urls = [];
  const answers = [reply(200, empty), reply(500, { error: "Internal server error" })];
  const { C2F } = withState(undefined, { fetch: (url) => { urls.push(url); return Promise.resolve(answers.shift()); } });

  assert.deepEqual(await C2F.loadDiary("2026-11-20"), { day: "2026-11-20", totals: { k: 0, p: 0, c: 0, f: 0 }, entries: [] });
  assert.deepEqual(urls, ["http://localhost:3000/diary?date=2026-11-20"]);
  await assert.rejects(C2F.loadDiary("2026-11-20"), { status: 500 });
});

test("loadTotals returns the totals by day and leaves out days without entries; errors are passed on", async () => {
  const days = [
    { day: "2026-11-19", entries: 1, kcal: 1800, protein: 90, carbs: 200, fat: 60 },
    { day: "2026-11-20", entries: 2, kcal: 500, protein: 30, carbs: 50, fat: 20 },
  ];
  const urls = [];
  const answers = [reply(200, { from: "2026-11-14", to: "2026-11-20", days }), reply(200, { from: "a", to: "b", days: [] }), reply(401, { error: "x" })];
  const { C2F } = withState(undefined, { fetch: (url) => { urls.push(url); return Promise.resolve(answers.shift()); } });

  assert.deepEqual(await C2F.loadTotals("2026-11-14", "2026-11-20"), {
    "2026-11-19": { k: 1800, p: 90, c: 200, f: 60 },
    "2026-11-20": { k: 500, p: 30, c: 50, f: 20 },
  });
  assert.deepEqual(urls, ["http://localhost:3000/diary/totals?from=2026-11-14&to=2026-11-20"]);
  assert.deepEqual(await C2F.loadTotals("a", "b"), {});
  await assert.rejects(C2F.loadTotals("a", "b"), { status: 401 });
});

/* ---------- daily target (Mifflin-St Jeor) ---------- */

function targetsFor(profile) {
  const { C2F } = withState({ profile, fast: {}, ue: [] });
  return C2F.targets();
}

test("targets for a man who keeps his weight", () => {
  // BMR = 10*75 + 6.25*180 - 5*22 + 5 = 1770; TDEE = 1770 * 1.2 = 2124 -> 2120; carbs = (2120 - 120*4 - 71*9) / 4 = 250
  assert.deepEqual(targetsFor({ sex: "m", age: 22, h: 180, w: 75, act: 0, goal: "halten" }), { bmr: 1770, tdee: 2124, k: 2120, p: 120, c: 250, f: 71 });
});

test("targets for a woman: -161, goals change the calories, unknown goal counts as keep", () => {
  const base = { sex: "w", age: 30, h: 165, w: 60, act: 2 };
  // BMR = 600 + 1031.25 - 150 - 161 = 1320.25; TDEE = 2046.4
  assert.equal(targetsFor({ ...base, goal: "halten" }).bmr, 1320);
  assert.equal(targetsFor({ ...base, goal: "halten" }).k, 2050);
  assert.equal(targetsFor({ ...base, goal: "abnehmen" }).k, 1650);
  assert.equal(targetsFor({ ...base, goal: "zunehmen" }).k, 2350);
  assert.equal(targetsFor({ ...base, goal: "unknown" }).k, 2050);
});

test("targets never go below the minimum (1500 men, 1200 women) and fix invalid profile values", () => {
  assert.equal(targetsFor({ sex: "m", age: 100, h: 120, w: 35, act: 0, goal: "abnehmen" }).k, 1500);
  assert.equal(targetsFor({ sex: "w", age: 100, h: 120, w: 35, act: 0, goal: "abnehmen" }).k, 1200);
  // invalid values -> defaults 22 years, 180 cm, 75 kg
  assert.equal(targetsFor({ sex: "m", age: "x", h: "", w: null, act: 0, goal: "halten" }).bmr, 1770);
});

/* ---------- warnings (F06) ---------- */

const target = { k: 2000, p: 100, c: 250, f: 70 };

test("status: none without intake, high above 115 %, low below 70 % for past days", () => {
  const { C2F } = withState();
  assert.equal(C2F.status({ k: 0 }, target, false), "none");
  assert.equal(C2F.status({ k: 2400 }, target, false), "high");
  assert.equal(C2F.status({ k: 1000 }, target, false), "low");
  assert.equal(C2F.status({ k: 1800 }, target, false), "ok");
});

test("status for today warns about too little only from 18:00", (t) => {
  const { C2F } = withState();
  t.mock.timers.enable({ apis: ["Date"], now: new Date(2026, 10, 20, 12, 0) });
  assert.equal(C2F.status({ k: 1000 }, target, true), "ok");
  t.mock.timers.setTime(new Date(2026, 10, 20, 19, 0).getTime());
  assert.equal(C2F.status({ k: 1000 }, target, true), "low");
});

test("checks lists the warnings for too much, too little, fat and protein", (t) => {
  const { C2F } = withState();
  assert.deepEqual(C2F.checks({ k: 0, p: 0, f: 0 }, target, false), []);
  assert.deepEqual(C2F.checks({ k: 1900, p: 90, f: 60 }, target, false), []);

  const high = C2F.checks({ k: 2500, p: 50, f: 100 }, target, false);
  assert.deepEqual(high.map((w) => w.lv), ["bad", "warn", "warn"]);
  assert.match(high[0].txt, /500 kcal über dem Tagesziel/);

  const low = C2F.checks({ k: 1000, p: 80, f: 30 }, target, false);
  assert.deepEqual(low, [{ lv: "warn", txt: "Zu wenig: nur 50 % des Tagesziels erreicht." }]);

  // today before 18:00: no protein warning yet
  t.mock.timers.enable({ apis: ["Date"], now: new Date(2026, 10, 20, 9, 0) });
  assert.deepEqual(C2F.checks({ k: 1500, p: 10, f: 30 }, target, true), []);
});

test("defMeal picks the meal from the time of day", (t) => {
  const { C2F } = withState();
  t.mock.timers.enable({ apis: ["Date"], now: new Date(2026, 10, 20, 8, 0) });
  const at = (h) => {
    t.mock.timers.setTime(new Date(2026, 10, 20, h, 0).getTime());
    return C2F.defMeal();
  };
  assert.deepEqual([at(8), at(12), at(16), at(19)], [0, 1, 3, 2]);
});

/* ---------- units (T101) ---------- */

test("units: defaults, old saved states without units and partly saved units", () => {
  assert.deepEqual(withState().C2F.S.units, { energy: "kcal", weight: "kg", height: "cm", mass: "g" });
  assert.deepEqual(withState({ profile: {}, fast: {} }).C2F.S.units, { energy: "kcal", weight: "kg", height: "cm", mass: "g" });
  assert.deepEqual(withState({ profile: {}, fast: {}, units: { energy: "kj" } }).C2F.S.units, { energy: "kj", weight: "kg", height: "cm", mass: "g" });
  assert.deepEqual(withState({ profile: {}, fast: {}, units: null }).C2F.S.units.energy, "kcal");
});

test("resetState also restores the metric units", () => {
  const { C2F } = withState({ profile: {}, fast: {}, units: { energy: "kj", mass: "oz" } });
  assert.equal(C2F.S.units.energy, "kj");
  C2F.resetState();
  assert.deepEqual(C2F.S.units, { energy: "kcal", weight: "kg", height: "cm", mass: "g" });
});

test("checks shows the excess in the chosen energy unit", () => {
  const { C2F } = withState({ profile: {}, fast: {}, units: { energy: "kj" } });
  const out = C2F.checks({ k: 2600, p: 100, c: 300, f: 60 }, { k: 2000, p: 100, c: 250, f: 70 }, false);
  assert.equal(out[0].txt, "Zu viel: 2.510 kJ über dem Tagesziel.");
});

/* ---------- profile from the server (T120) ---------- */

const apiProfile = { sex: "female", age: 30, height: 165, weight: 60, activityLevel: 2, goal: "lose" };

test("loadProfile takes the profile of the server into the local state and saves it", async () => {
  const { C2F, storage } = withState({ profile: { sex: "m", age: 22, h: 180, w: 75, act: 1, goal: "halten" }, fast: {} }, { fetch: () => Promise.resolve(reply(200, apiProfile)) });
  const remote = await C2F.loadProfile();
  assert.deepEqual(remote, { sex: "w", goal: "abnehmen", age: 30, h: 165, w: 60, act: 2 });
  assert.deepEqual(C2F.S.profile, { sex: "w", age: 30, h: 165, w: 60, act: 2, goal: "abnehmen" });
  assert.equal(JSON.parse(storage.data.get(KEY)).profile.age, 30);
});

test("loadProfile keeps the local profile while the server has none (404) and passes errors on", async () => {
  const none = withState(undefined, { fetch: () => Promise.resolve(reply(404, { error: "Profile not found" })) });
  const before = { ...none.C2F.S.profile };
  assert.equal(await none.C2F.loadProfile(), null);
  assert.deepEqual(none.C2F.S.profile, before);

  const down = withState(undefined, { fetch: () => Promise.reject(new Error("offline")) });
  await assert.rejects(down.C2F.loadProfile(), { status: 0 });
});

test("refreshProfile never fails: without server the local profile counts", async () => {
  const down = withState(undefined, { fetch: () => Promise.reject(new Error("offline")) });
  const before = { ...down.C2F.S.profile };
  assert.equal(await down.C2F.refreshProfile(), null);
  assert.deepEqual(down.C2F.S.profile, before);

  const ok = withState(undefined, { fetch: () => Promise.resolve(reply(200, apiProfile)) });
  assert.equal((await ok.C2F.refreshProfile()).age, 30);
  assert.equal(ok.C2F.S.profile.age, 30);
});

/* ---------- settings, favorites, recent products from the server (T121-T123) ---------- */

const P1 = { id: 1, barcode: "12345678", name: "Yogurt", brand: "Farm", kcal: 59, protein: 10, carbs: 3.2, fat: 1.5 };
const P2 = { id: 2, barcode: "23456789", name: "Oat Milk", brand: "Plant", kcal: 42, protein: 1, carbs: 7, fat: 1 };
const p1 = { id: 1, bc: "12345678", name: "Yogurt", brand: "Farm", k: 59, p: 10, c: 3.2, f: 1.5 };
const p2 = { id: 2, bc: "23456789", name: "Oat Milk", brand: "Plant", k: 42, p: 1, c: 7, f: 1 };
const NO_ROUTE = reply(404, { error: "Not found" });
/** fetch that answers by path and records the calls */
function server(routes) {
  const calls = [];
  const fetch = (url, init) => {
    const path = url.replace("http://localhost:3000", "");
    calls.push(`${init.method} ${path}`);
    const answer = routes[`${init.method} ${path}`] ?? NO_ROUTE;
    return Promise.resolve(answer instanceof Error ? Promise.reject(answer) : answer);
  };
  return { fetch, calls };
}

test("loadSettings takes the known units of the server, ignores unknown ones and saves", async () => {
  const s = server({ "GET /settings": reply(200, { units: { energy: "kj", weight: "stone", height: "in" } }) });
  const { C2F, storage } = withState(undefined, { fetch: s.fetch });
  await C2F.loadSettings();
  assert.deepEqual(C2F.S.units, { energy: "kj", weight: "kg", height: "in", mass: "g" });
  assert.equal(JSON.parse(storage.data.get(KEY)).units.energy, "kj");
});

test("loadSettings copes with an answer without units and with nothing saved on the server", async () => {
  const a = withState(undefined, { fetch: server({ "GET /settings": reply(200, {}) }).fetch });
  await a.C2F.loadSettings();
  assert.equal(a.C2F.S.units.energy, "kcal");
  const b = withState({ profile: {}, fast: {}, units: { energy: "kj" } }, { fetch: server({}).fetch });
  assert.equal(await b.C2F.loadSettings(), null);
  assert.equal(b.C2F.S.units.energy, "kj");
});

test("refreshSettings and refreshAccount never fail; without server the local state counts", async () => {
  const down = withState(undefined, { fetch: () => Promise.reject(new Error("offline")) });
  assert.equal(await down.C2F.refreshSettings(), null);
  assert.deepEqual(await down.C2F.refreshAccount(), [null, null]);
  const ok = withState(undefined, { fetch: server({ "GET /profile": reply(200, { sex: "female", age: 30, height: 165, weight: 60, activityLevel: 2, goal: "lose" }), "GET /settings": reply(200, { units: { mass: "oz" } }) }).fetch });
  await ok.C2F.refreshAccount();
  assert.equal(ok.C2F.S.profile.age, 30);
  assert.equal(ok.C2F.S.units.mass, "oz");
});

test("saveSettings sends the chosen units to the server", async () => {
  const s = server({ "PUT /settings": reply(200, { units: {} }) });
  const { C2F } = withState({ profile: {}, fast: {}, units: { energy: "kj" } }, { fetch: s.fetch });
  await C2F.saveSettings();
  assert.deepEqual(s.calls, ["PUT /settings"]);
});

test("loadFavorites: the server list replaces the local one; later loads follow the server", async () => {
  const s = server({ "GET /favorites": reply(200, { items: [P2] }) });
  const { C2F, storage } = withState({ profile: {}, fast: {}, favs: [], favsUploaded: true }, { fetch: s.fetch });
  assert.deepEqual(await C2F.loadFavorites(), [p2]);
  assert.deepEqual(C2F.S.favs, [p2]);
  assert.equal(JSON.parse(storage.data.get(KEY)).favs[0].id, 2);

  // a favorite removed on another device is gone here too (no upload any more)
  const gone = server({ "GET /favorites": reply(200, { items: [] }) });
  const again = withState({ profile: {}, fast: {}, favs: [p1], favsUploaded: true }, { fetch: gone.fetch });
  assert.deepEqual(await again.C2F.loadFavorites(), []);
  assert.deepEqual(gone.calls, ["GET /favorites"]);
});

test("loadFavorites: the first time, local favorites missing on the server are uploaded and merged", async () => {
  const s = server({ "GET /favorites": reply(200, { items: [P2] }), "PUT /favorites/1": reply(204) });
  const { C2F } = withState({ profile: {}, fast: {}, favs: [p1, p2] }, { fetch: s.fetch });
  const list = await C2F.loadFavorites();
  assert.deepEqual(list.map((f) => f.id), [2, 1]);
  assert.deepEqual(s.calls, ["GET /favorites", "PUT /favorites/1"]);
  assert.equal(C2F.S.favsUploaded, true);
});

test("loadFavorites keeps the local list without endpoint and passes other errors on", async () => {
  const none = withState({ profile: {}, fast: {}, favs: [p1] }, { fetch: server({}).fetch });
  assert.equal(await none.C2F.loadFavorites(), null);
  assert.deepEqual(none.C2F.S.favs, [p1]);
  assert.equal(none.C2F.S.favsUploaded, false);
  const down = withState(undefined, { fetch: () => Promise.reject(new Error("offline")) });
  await assert.rejects(down.C2F.loadFavorites(), { status: 0 });
});

test("setFavorite changes the local list at once (newest first, no duplicates) and tells the server", async () => {
  const s = server({ "PUT /favorites/1": reply(204), "DELETE /favorites/1": reply(204) });
  const { C2F } = withState({ profile: {}, fast: {}, favs: [p2] }, { fetch: s.fetch });
  assert.equal(await C2F.setFavorite(p1, true), true);
  assert.deepEqual(C2F.S.favs.map((f) => f.id), [1, 2]);
  await C2F.setFavorite(p1, true);
  assert.equal(C2F.S.favs.length, 2);
  assert.equal(await C2F.setFavorite(p1, false), true);
  assert.deepEqual(C2F.S.favs.map((f) => f.id), [2]);
  assert.deepEqual(s.calls, ["PUT /favorites/1", "PUT /favorites/1", "DELETE /favorites/1"]);
});

test("loadRecent replaces the local list with the recently logged products of the server", async () => {
  const s = server({ "GET /intake/recent?limit=10": reply(200, { items: [P2, P1] }) });
  const { C2F, storage } = withState({ profile: {}, fast: {}, recent: [p1] }, { fetch: s.fetch });
  assert.deepEqual((await C2F.loadRecent()).map((r) => r.id), [2, 1]);
  assert.deepEqual(C2F.S.recent.map((r) => r.id), [2, 1]);
  assert.equal(JSON.parse(storage.data.get(KEY)).recent.length, 2);

  const none = withState({ profile: {}, fast: {}, recent: [p1] }, { fetch: server({}).fetch });
  assert.equal(await none.C2F.loadRecent(), null);
  assert.deepEqual(none.C2F.S.recent, [p1]);
});

test("refreshLists loads favorites and recent products and never fails", async () => {
  const s = server({ "GET /favorites": reply(200, { items: [P1] }), "GET /intake/recent?limit=10": reply(200, { items: [P2] }) });
  const { C2F } = withState(undefined, { fetch: s.fetch });
  await C2F.refreshLists();
  assert.equal(C2F.S.favs[0].id, 1);
  assert.equal(C2F.S.recent[0].id, 2);

  const down = withState(undefined, { fetch: () => Promise.reject(new Error("offline")) });
  assert.deepEqual(await down.C2F.refreshLists(), [null, null]);
});
