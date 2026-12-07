// T108: response times of the API with several users at the same time (NF03, NF04).
// Usage: node scripts/load-test.js [users] [rounds] [url]   (default: 3 users, 20 rounds, http://localhost:3100)
// The script writes test users, products and entries, so run it against the test database only:
//   npx cross-env NODE_ENV=test PORT=3100 node src/index.js
import { performance } from "node:perf_hooks";

const users = Number(process.argv[2] ?? 3);
const rounds = Number(process.argv[3] ?? 20);
const baseUrl = process.argv[4] ?? "http://localhost:3100";
const run = Date.now();
const times = new Map();
let errors = 0;

async function call(name, method, path, token, body) {
  const start = performance.now();
  const response = await fetch(baseUrl + path, {
    method,
    headers: { "Content-Type": "application/json", ...(token && { Authorization: `Bearer ${token}` }) },
    body: body && JSON.stringify(body),
  });
  const data = await response.json();
  if (!times.has(name)) times.set(name, []);
  times.get(name).push(performance.now() - start);
  if (!response.ok) errors += 1;
  return data;
}

function percentile(sorted, p) {
  return sorted[Math.max(0, Math.ceil((p / 100) * sorted.length) - 1)];
}

// Preparation: one account and one product per user. Not part of the parallel measurement below.
const accounts = [];
for (let i = 0; i < users; i += 1) {
  const credentials = { email: `load-${run}-${i}@commit2fit.test`, password: `Load-${run}` };
  const { token } = await call("POST /auth/register", "POST", "/auth/register", null, credentials);
  const product = { name: `Load product ${run}-${i}`, kcal: 100, protein: 10, carbs: 10, fat: 2 };
  const { id } = await call("POST /products", "POST", "/products", token, product);
  accounts.push({ token, productId: id, credentials });
}
times.clear();

// All users log in at the same moment, then everyone works through the typical app calls without a pause.
const day = new Date().toLocaleDateString("en-CA", { timeZone: "Europe/Vienna" });
const start = performance.now();
await Promise.all(
  accounts.map(async ({ token, productId, credentials }) => {
    await call("POST /auth/login", "POST", "/auth/login", null, credentials);
    for (let i = 0; i < rounds; i += 1) {
      await call("GET /products?search=", "GET", "/products?search=load", token);
      await call("POST /intake", "POST", "/intake", token, { productId, amountG: 100, meal: "lunch" });
      await call("GET /diary", "GET", `/diary?date=${day}`, token);
      await call("GET /diary/totals", "GET", `/diary/totals?from=${day}&to=${day}`, token);
    }
  })
);
const seconds = (performance.now() - start) / 1000;

const rows = [...times].map(([endpoint, values]) => {
  const sorted = values.sort((a, b) => a - b);
  return {
    endpoint,
    requests: sorted.length,
    "median (ms)": Math.round(percentile(sorted, 50)),
    "p95 (ms)": Math.round(percentile(sorted, 95)),
    "max (ms)": Math.round(sorted.at(-1)),
  };
});
const total = rows.reduce((sum, row) => sum + row.requests, 0);
console.log(`${users} users, ${rounds} rounds: ${total} requests in ${seconds.toFixed(1)} s, ${errors} errors`);
console.table(rows);
process.exitCode = errors > 0 ? 1 : 0;
