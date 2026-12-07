// T103: API tests for the fasting endpoints (US11): authentication, start/stop, history, validation, owner isolation.
import test, { beforeEach } from "node:test";
import assert from "node:assert/strict";
import supertest from "supertest";
import app from "../src/app.js";
import { resetTables } from "../src/db.js";

const request = supertest(app);
const PASSWORD = "Password123!";
const ramadan = { model: "Ramadan", firstDay: "2027-02-08", lastDay: "2027-03-09", from: "05:30", to: "18:00" };

beforeEach(async () => {
  await resetTables();
});

async function registerUser(email) {
  const response = await request.post("/auth/register").send({ email, password: PASSWORD });
  assert.equal(response.status, 201);
  return response.body.token;
}

function auth(token) {
  return { Authorization: `Bearer ${token}` };
}

function start(token, body) {
  return request.post("/fasting").set(auth(token)).send(body);
}

function end(token, body) {
  return request.post("/fasting/end").set(auth(token)).send(body);
}

test("all fasting endpoints require authentication", async () => {
  const responses = await Promise.all([
    request.post("/fasting").send({ model: "16:8" }),
    request.get("/fasting"),
    request.get("/fasting/active"),
    request.post("/fasting/end"),
  ]);
  for (const response of responses) {
    assert.equal(response.status, 401);
  }
});

test("start, read and stop an interval session", async () => {
  const token = await registerUser("interval@commit2fit.test");

  const started = await start(token, { model: "16:8", startedAt: "2026-12-07T20:00:00+01:00" });
  assert.equal(started.status, 201);
  assert.equal(started.body.model, "16:8");
  assert.equal(started.body.active, true);
  assert.equal(started.body.startedAt, "2026-12-07T19:00:00.000Z");
  assert.equal(started.body.plannedEnd, "2026-12-08T11:00:00.000Z");

  const active = await request.get("/fasting/active").set(auth(token));
  assert.equal(active.status, 200);
  assert.deepEqual(active.body, started.body);

  const ended = await end(token, { endedAt: "2026-12-08T12:30:00+01:00" });
  assert.equal(ended.status, 200);
  assert.equal(ended.body.id, started.body.id);
  assert.equal(ended.body.active, false);
  assert.equal(ended.body.endedAt, "2026-12-08T11:30:00.000Z");
});

test("without a running session GET /fasting/active and POST /fasting/end return 404", async () => {
  const token = await registerUser("idle@commit2fit.test");
  for (const response of [await request.get("/fasting/active").set(auth(token)), await end(token)]) {
    assert.equal(response.status, 404);
    assert.deepEqual(response.body, { error: "No fasting session is running" });
  }
});

test("POST /fasting/end without a body ends the session now", async () => {
  const token = await registerUser("now@commit2fit.test");
  await start(token, { model: "18:6" });
  const ended = await end(token);
  assert.equal(ended.status, 200);
  assert.ok(Math.abs(Date.parse(ended.body.endedAt) - Date.now()) < 5000);
});

test("a Ramadan session keeps its days and daily window", async () => {
  const token = await registerUser("ramadan@commit2fit.test");
  const started = await start(token, ramadan);
  assert.equal(started.status, 201);
  assert.equal(started.body.plannedEnd, null);
  assert.equal(started.body.ramadanFirstDay, "2027-02-08");
  assert.equal(started.body.ramadanLastDay, "2027-03-09");
  assert.equal(started.body.from, "05:30");
  assert.equal(started.body.to, "18:00");
});

test("a second running session returns 409, also when two devices start at the same time", async () => {
  const email = "devices@commit2fit.test";
  const phone = await registerUser(email);
  const login = await request.post("/auth/login").send({ email, password: PASSWORD });
  const tablet = login.body.token;

  const responses = await Promise.all([start(phone, { model: "16:8" }), start(tablet, { model: "20:4" })]);
  assert.deepEqual(responses.map((response) => response.status).sort(), [201, 409]);

  const onPhone = await request.get("/fasting/active").set(auth(phone));
  const onTablet = await request.get("/fasting/active").set(auth(tablet));
  assert.deepEqual(onPhone.body, onTablet.body);
});

test("POST /fasting returns 400 for invalid input, never 500", async () => {
  const token = await registerUser("invalid@commit2fit.test");
  const badRequests = [
    {},
    { model: "12:12" },
    { model: ["16:8"] },
    { model: "16:8", startedAt: null },
    { model: "16:8", startedAt: 5 },
    { model: "16:8", startedAt: "2026-12-07T20:00" },
    { model: "16:8", startedAt: "2026-02-30T10:00:00Z" },
    { ...ramadan, lastDay: "2027-02-30" },
    { ...ramadan, lastDay: "2027-02-01" },
    { ...ramadan, from: null },
    { ...ramadan, from: ["05:30"] },
    { ...ramadan, to: ["18:00"] },
    { ...ramadan, to: "05:00" },
  ];
  for (const body of badRequests) {
    const response = await start(token, body);
    assert.equal(response.status, 400, JSON.stringify(body));
    assert.equal(typeof response.body.error, "string", JSON.stringify(body));
  }
  assert.equal((await request.get("/fasting/active").set(auth(token))).status, 404);
});

test("POST /fasting/end returns 400 for an invalid time and the session keeps running", async () => {
  const token = await registerUser("badend@commit2fit.test");
  await start(token, { model: "16:8" });
  for (const endedAt of ["now", null, 5, "2026-02-30T10:00:00Z"]) {
    const response = await end(token, { endedAt });
    assert.equal(response.status, 400, String(endedAt));
  }
  assert.equal((await request.get("/fasting/active").set(auth(token))).status, 200);
});

test("GET /fasting lists the own sessions newest first and checks the limit", async () => {
  const token = await registerUser("history@commit2fit.test");
  const other = await registerUser("other@commit2fit.test");
  await start(token, { model: "16:8", startedAt: "2026-12-01T20:00:00+01:00" });
  await end(token, { endedAt: "2026-12-02T12:00:00+01:00" });
  await start(token, { model: "18:6", startedAt: "2026-12-05T20:00:00+01:00" });

  const all = await request.get("/fasting").set(auth(token));
  assert.equal(all.status, 200);
  assert.deepEqual(
    all.body.items.map((session) => [session.model, session.active]),
    [["18:6", true], ["16:8", false]]
  );

  const one = await request.get("/fasting").query({ limit: 1 }).set(auth(token));
  assert.deepEqual(one.body.items.map((session) => session.model), ["18:6"]);

  for (const limit of ["0", "101", "1.5", "abc", ""]) {
    const response = await request.get("/fasting").query({ limit }).set(auth(token));
    assert.equal(response.status, 400, `limit=${limit}`);
  }

  // Other users neither see nor stop the session.
  assert.deepEqual((await request.get("/fasting").set(auth(other))).body, { items: [] });
  assert.equal((await end(other)).status, 404);
  assert.equal((await request.get("/fasting/active").set(auth(token))).status, 200);
});
