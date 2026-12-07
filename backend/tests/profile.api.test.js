// T102: API tests for GET/PUT /profile (US07): authentication, validation, owner isolation, two devices.
import test, { beforeEach } from "node:test";
import assert from "node:assert/strict";
import supertest from "supertest";
import app from "../src/app.js";
import { resetTables } from "../src/db.js";

const request = supertest(app);
const PASSWORD = "Password123!";
const valid = { sex: "female", age: 30, height: 168, weight: 62.5, activityLevel: 2, goal: "lose" };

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

function fieldsOf({ updatedAt, ...fields }) {
  assert.ok(!Number.isNaN(Date.parse(updatedAt)));
  return fields;
}

test("the profile endpoints require authentication", async () => {
  assert.equal((await request.get("/profile")).status, 401);
  assert.equal((await request.put("/profile").send(valid)).status, 401);
});

test("GET /profile returns 404 until a profile is saved", async () => {
  const token = await registerUser("new@commit2fit.test");
  const response = await request.get("/profile").set(auth(token));
  assert.equal(response.status, 404);
  assert.deepEqual(response.body, { error: "Profile not found" });
});

test("PUT /profile creates the profile and replaces it on the next call", async () => {
  const token = await registerUser("save@commit2fit.test");

  const created = await request.put("/profile").set(auth(token)).send(valid);
  assert.equal(created.status, 200);
  assert.deepEqual(fieldsOf(created.body), valid);

  const changed = { ...valid, weight: 60, goal: "maintain" };
  const replaced = await request.put("/profile").set(auth(token)).send(changed);
  assert.equal(replaced.status, 200);

  const loaded = await request.get("/profile").set(auth(token));
  assert.equal(loaded.status, 200);
  assert.deepEqual(loaded.body, replaced.body);
  assert.deepEqual(fieldsOf(loaded.body), changed);
});

test("PUT /profile returns 400 for invalid input and keeps the saved profile", async () => {
  const token = await registerUser("invalid@commit2fit.test");
  await request.put("/profile").set(auth(token)).send(valid);

  const badRequests = [
    {},
    [],
    { ...valid, sex: "x" },
    { ...valid, age: 11 },
    { ...valid, age: 30.5 },
    { ...valid, height: 231 },
    { ...valid, weight: "62" },
    { ...valid, activityLevel: 4 },
    { ...valid, goal: null },
  ];
  for (const body of badRequests) {
    const response = await request.put("/profile").set(auth(token)).send(body);
    assert.equal(response.status, 400, JSON.stringify(body));
    assert.equal(typeof response.body.error, "string", JSON.stringify(body));
  }

  const loaded = await request.get("/profile").set(auth(token));
  assert.deepEqual(fieldsOf(loaded.body), valid);
});

test("the profile is the same on two devices and not visible to other users", async () => {
  const email = "devices@commit2fit.test";
  const phone = await registerUser(email);
  const other = await registerUser("other@commit2fit.test");
  const login = await request.post("/auth/login").send({ email, password: PASSWORD });

  // A userId in the body must not change whose profile is written.
  await request.put("/profile").set(auth(phone)).send({ ...valid, userId: 2 });

  const tablet = await request.get("/profile").set(auth(login.body.token));
  assert.deepEqual(fieldsOf(tablet.body), valid);
  assert.equal((await request.get("/profile").set(auth(other))).status, 404);
});
