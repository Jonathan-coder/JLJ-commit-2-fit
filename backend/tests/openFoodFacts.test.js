// T105: tests for the Open Food Facts client (T055, US16). fetch is replaced by a fake, so no test uses the internet.
import test, { beforeEach, afterEach, mock } from "node:test";
import assert from "node:assert/strict";
import supertest from "supertest";
import app from "../src/app.js";
import { pool, resetTables } from "../src/db.js";
import { fetchOffProduct, isComplete, mapOffProduct } from "../src/services/openFoodFacts.js";

const request = supertest(app);
const BARCODE = "3017620422003";
let fetchMock;
let warnMock;

// Shape of a real answer (GET /api/v2/product/3017620422003.json), reduced to the fields we use.
function offProduct(overrides = {}, nutriments = {}) {
  return {
    code: BARCODE,
    product_name: "Nutella",
    brands: "Ferrero, Nutella",
    nutriments: {
      "energy-kcal_100g": 539,
      "energy-kj_100g": 2252,
      proteins_100g: 6.3,
      carbohydrates_100g: 57.5,
      fat_100g: 30.9,
      ...nutriments,
    },
    ...overrides,
  };
}

function answer(product) {
  return async () => Response.json(product ? { status: 1, product } : { status: 0 });
}

beforeEach(async () => {
  await resetTables();
  fetchMock = mock.method(globalThis, "fetch", answer(null));
  warnMock = mock.method(console, "warn", () => {});
});

afterEach(() => {
  mock.restoreAll();
});

async function registerUser(email = "off@commit2fit.test") {
  const response = await request.post("/auth/register").send({ email, password: "Password123!" });
  assert.equal(response.status, 201);
  return response.body.token;
}

function getProduct(token, barcode = BARCODE) {
  return request.get(`/products/${barcode}`).set("Authorization", `Bearer ${token}`);
}

async function countProducts() {
  const result = await pool.query("SELECT COUNT(*)::int AS n FROM products");
  return result.rows[0].n;
}

test("mapOffProduct maps the fields and takes the first brand", () => {
  assert.deepEqual(mapOffProduct(BARCODE, offProduct()), {
    barcode: BARCODE,
    externalId: BARCODE,
    name: "Nutella",
    brand: "Ferrero",
    kcal: 539,
    protein: 6.3,
    carbs: 57.5,
    fat: 30.9,
  });
});

test("mapOffProduct calculates kcal from kJ if kcal is missing or implausible", () => {
  for (const kcal of [undefined, 2252]) {
    const mapped = mapOffProduct(BARCODE, offProduct({}, { "energy-kcal_100g": kcal }));
    assert.equal(mapped.kcal, 538.2, String(kcal));
  }
});

test("mapOffProduct rounds to 2 decimals and keeps 0", () => {
  const mapped = mapOffProduct(BARCODE, offProduct({}, { proteins_100g: 0, fat_100g: 1.23456 }));
  assert.equal(mapped.protein, 0);
  assert.equal(mapped.fat, 1.23);
  assert.equal(isComplete(mapped), true);
});

test("mapOffProduct returns null for missing and implausible values", () => {
  assert.deepEqual(mapOffProduct(BARCODE, {}), {
    barcode: BARCODE,
    externalId: BARCODE,
    name: null,
    brand: null,
    kcal: null,
    protein: null,
    carbs: null,
    fat: null,
  });
  for (const value of [-1, 101, "6.3", null, NaN]) {
    const mapped = mapOffProduct(BARCODE, offProduct({}, { proteins_100g: value }));
    assert.equal(mapped.protein, null, String(value));
    assert.equal(isComplete(mapped), false, String(value));
  }
});

test("fetchOffProduct sends the barcode, a User-Agent and a timeout", async () => {
  await fetchOffProduct(BARCODE);
  const [url, options] = fetchMock.mock.calls[0].arguments;
  assert.equal(
    url,
    `https://world.openfoodfacts.org/api/v2/product/${BARCODE}.json?fields=code,product_name,brands,nutriments`
  );
  assert.match(options.headers["User-Agent"], /^Commit2Fit/);
  assert.ok(options.signal instanceof AbortSignal);
});

test("fetchOffProduct returns null without a warning if OFF does not know the barcode", async () => {
  assert.equal(await fetchOffProduct(BARCODE), null);
  fetchMock.mock.mockImplementation(async () => new Response("", { status: 404 }));
  assert.equal(await fetchOffProduct(BARCODE), null);
  assert.equal(warnMock.mock.callCount(), 0);
});

test("fetchOffProduct returns null and logs a warning for a timeout, a server error or an unreadable answer", async () => {
  const failures = [
    async () => {
      throw new DOMException("The operation was aborted due to timeout", "TimeoutError");
    },
    async () => new Response("", { status: 503 }),
    async () => new Response("<html>maintenance</html>"),
    async () => Response.json({ status: 1 }),
  ];
  for (const [index, failure] of failures.entries()) {
    fetchMock.mock.mockImplementation(failure);
    assert.equal(await fetchOffProduct(BARCODE), null);
    assert.equal(warnMock.mock.callCount(), index + 1);
  }
});

test("GET /products/:barcode saves an unknown product from OFF once and then uses the own database", async () => {
  const token = await registerUser();
  fetchMock.mock.mockImplementation(answer(offProduct()));

  const first = await getProduct(token);
  assert.equal(first.status, 200);
  assert.equal(first.body.barcode, BARCODE);
  assert.equal(first.body.name, "Nutella");
  assert.equal(first.body.kcal, 539);
  assert.equal(first.body.source, "openfoodfacts");

  const second = await getProduct(token);
  assert.deepEqual(second.body, first.body);
  assert.equal(fetchMock.mock.callCount(), 1);
});

test("an incomplete OFF product is not saved, the 404 answer contains the values found", async () => {
  const token = await registerUser();
  fetchMock.mock.mockImplementation(answer(offProduct({ brands: "" }, { proteins_100g: undefined })));

  const response = await getProduct(token);
  assert.equal(response.status, 404);
  assert.deepEqual(response.body, {
    error: "Product not found",
    suggestion: { barcode: BARCODE, name: "Nutella", brand: null, kcal: 539, protein: null, carbs: 57.5, fat: 30.9 },
  });
  assert.equal(await countProducts(), 0);
});

test("if OFF is down the answer is a normal 404, so the user can enter the product manually", async () => {
  const token = await registerUser();
  fetchMock.mock.mockImplementation(async () => {
    throw new TypeError("fetch failed");
  });
  const response = await getProduct(token);
  assert.equal(response.status, 404);
  assert.deepEqual(response.body, { error: "Product not found" });
});

test("OFF is not called for known products, invalid barcodes or without login", async () => {
  const token = await registerUser();
  await request
    .post("/products")
    .set("Authorization", `Bearer ${token}`)
    .send({ barcode: BARCODE, name: "Own entry", kcal: 1, protein: 1, carbs: 1, fat: 1 });

  const known = await getProduct(token);
  assert.equal(known.body.name, "Own entry");
  assert.equal(known.body.source, "manual");
  assert.equal((await getProduct(token, "abc")).status, 400);
  assert.equal((await request.get("/products/12345678")).status, 401);
  assert.equal(fetchMock.mock.callCount(), 0);
});

test("two forms of one barcode (12 and 13 digits) lead to one product", async () => {
  const token = await registerUser();
  fetchMock.mock.mockImplementation(answer(offProduct({ code: "0049000028911" })));

  const short = await getProduct(token, "049000028911");
  const long = await getProduct(token, "0049000028911");
  assert.equal(short.status, 200);
  assert.equal(long.status, 200);
  assert.equal(long.body.id, short.body.id);
  assert.equal(await countProducts(), 1);
});

test("parallel scans of the same unknown product create it only once", async () => {
  const token = await registerUser();
  fetchMock.mock.mockImplementation(answer(offProduct()));

  const responses = await Promise.all([getProduct(token), getProduct(token), getProduct(token)]);
  assert.deepEqual(responses.map((response) => response.status), [200, 200, 200]);
  assert.equal(new Set(responses.map((response) => response.body.id)).size, 1);
  assert.equal(await countProducts(), 1);
});
