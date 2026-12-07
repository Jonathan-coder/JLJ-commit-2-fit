# Test plan – Commit2Fit

Owner: Test Engineer (Sprint 3/4). Status: Sprint 5 (T073, updated with T110).

## 1. Strategy

| Level | What | Tool | Where |
|---|---|---|---|
| Database / repository | Migrations, constraints, views, diary queries, profiles, fasting sessions | `node:test` + PostgreSQL test database | `backend/tests/diary.test.js`, `profiles.test.js`, `fasting.test.js` |
| API integration | Every REST endpoint incl. auth, validation (400/404, never 500), owner isolation | `node:test` + `supertest` | `auth`, `products`, `diary.api`, `profile.api`, `fasting.api` tests |
| Concurrency | Several users at the same time (NF03) | `supertest`, parallel requests | `backend/tests/concurrency.test.js` |
| External API (T105) | Open Food Facts client: mapping, unknown barcode, missing values, timeout, API error; `fetch` is replaced by a fake, so the tests need no internet | `node:test` mocks | `backend/tests/openFoodFacts.test.js` |
| API contract | `openapi.yaml` is a valid OpenAPI document | `@apidevtools/swagger-parser` | `backend/tests/openapi.test.js` |
| Backend units | App routes, error handler, configuration, test reset | `node:test` | `backend/tests/app.test.js` |
| Frontend units (T083) | Every public function of the frontend scripts (`C2F.*` in util, config, api, data, state, fasting, ui) | `node:test`, browser APIs replaced by fakes (`frontend/tests/helpers.cjs`) | `frontend/tests/*.test.cjs` |
| Manual / browser | Page scripts (`heute.js`, `produkte.js`, `fasten.js`, …: DOM and click handling, no public functions), responsive layout (NF02), usability (NF01), load times (NF04) | Browser dev tools, test protocol | see US18 |

Rules for the automated tests:

- Tests run against the separate database `commit2fit_test`, never against the development data. `resetTables()` empties all tables before each test, so tests do not depend on each other.
- The suite runs sequentially (`--test-concurrency=1`) and tests are never skipped silently.
- Every endpoint gets at least: "requires authentication", the happy path, invalid input (must return 400/404, never 500) and, if data is per user, an owner-isolation test.
- Bugs found by tests are fixed together with a regression test (see section 5).

## 2. How to run

```bash
cd backend
npm run db:up        # PostgreSQL (also creates commit2fit_test)
npm test             # applies migrations to the test DB, then runs all tests
npm run test:coverage  # same, plus a coverage report (line / branch / function % per file)

cd ../frontend
npm test               # frontend unit tests, no npm install needed
npm run test:coverage  # same, plus coverage report
```

GitHub Actions (`.github/workflows/ci.yml`, T056) runs two jobs on every pull request and on pushes to `main`: `backend-tests` (`npm ci` and `npm run test:coverage` with a PostgreSQL service) and `frontend-tests` (`npm run test:coverage` in `frontend`). Both coverage tables are shown on the summary page of each run.

### Coverage (T081)

Coverage is measured with Node's built-in test coverage (`--experimental-test-coverage`), so no extra dependency is needed. Only files that the tests load are counted:

- Backend: all files in `backend/src`. The tests load `app.js` and therefore every route, middleware and repository. Only `index.js` (3 lines, starts the server) is not loaded.
- Frontend: the scripts with public functions (`util`, `config`, `api`, `data`, `state`, `fasting`, `ui`). The page scripts only wire up the DOM and are tested manually in the browser.

| | Tests | Lines | Branches | Functions |
|---|---|---|---|---|
| Backend, baseline 20.11.2026 (T081) | 38 | 96.9 % | 83.3 % | 90.7 % |
| Backend after T082/T083 | 65 | **100 %** | **100 %** | **100 %** |
| Frontend after T083 (before: no tests) | 65 | **100 %** | **100 %** | **100 %** |
| Frontend after T094–T100 (diary, history, profile via API) | 85 | **100 %** | **100 %** | **100 %** |
| Backend after T090–T092 (profiles, fasting sessions) | 85 | **100 %** | **100 %** | **100 %** |
| Backend after T102/T103 (profile and fasting endpoints) | 99 | **100 %** | **100 %** | **100 %** |
| Backend after T055/T105 (Open Food Facts) | 112 | **100 %** | **100 %** | **100 %** |
| Minimum in CI (both, CI fails below) | | 100 % | 100 % | 100 % |

Rules from the feedback of 20.11.2026:

- Every `if` is tested for both outcomes, true and false (branch coverage, T082). This also covers `? :`, `||` defaults and `&&` conditions.
- Every public function has at least one test (function coverage, T083): exported functions in the backend, functions on `C2F` in the frontend.
- A branch that can never be reached is removed instead of being "tested" (examples: `req.body || {}`, because `express.json()` always sets `req.body`; an empty Bearer token, because Node trims header values).
- New code must keep 100 %: otherwise the CI check fails.

## 3. Traceability: requirement → story → tests

| Req | Story | Automated tests | Status |
|---|---|---|---|
| F01 Select saved product | US02, US03 | `products`: search (case-insensitive, wildcard, pagination), get by barcode | covered (backend) |
| F09 Manual product entry | US05, US21 | `products`: create with kcal/protein/carbs/fat, validation (400), without barcode (missing/null/empty), several products without barcode (T078) | covered (backend); form checked in the browser |
| F03 Save product, no duplicates | US05 | `products`: create, trim barcode, validation, parallel create → one 201 + one 409 | covered |
| F04 Calculate & save intake | US08 | `diary`: addEntry calculates kcal/macros; `diary.api`: POST /intake (calculation, defaults, 400/404) | covered |
| F05 Intake history | US09, US17 | `diary`: totals per range; `diary.api`: GET /diary/totals (range, 400) | covered (backend) |
| F08 User diary | US17 | `diary`: day, totals, meals; `diary.api`: GET /diary, GET /intake, DELETE /intake/:id, Vienna day rule | covered (backend) |
| F11 Account & multi-device | US06 | `auth`: register, login, middleware, two logins → two valid tokens | covered |
| NF03 Simultaneous access | US12 | `concurrency`: 3 users in parallel (register, log, read), no errors, correct totals; load test with up to 200 users (section 6) | covered |
| C02 REST + documentation | US15 | `openapi`: spec is valid | covered |
| F10 External food database | US16 | `openFoodFacts`: mapping, save once, incomplete product → suggestion, OFF down, two barcode forms, parallel scans; frontend `api`: lookupBarcode | covered |
| F02 Scan | US03, US04 | barcode lookup: see F01 and F10 | **gap:** camera and label recognition are simulated in the frontend |
| F06 Warnings | US10 | frontend `state`: status/checks (too much, too little, fat, protein, 18:00 rule), daily target | covered (frontend) |
| F06 Profile for the daily target | US07 | `profiles`: create, replace, owner only, every invalid field → 400, DB limits; `profile.api`: GET/PUT /profile (404 before the first save, 400, two devices, owner only) | covered (backend) |
| F07 Fasting | US11 | frontend `fasting`: 16:8/18:6/20:4, Ramadan before / during (day X of N) / after, invalid dates and times (T077); backend `fasting`: sessions, planned end, Ramadan fields, one running session (409), end, history; `fasting.api`: start, active, end, history, 400/404/409, parallel start on two devices | covered (frontend + backend); fasting page not connected to the API yet |
| NF01 Usability, NF02 Responsive | US18 | – | responsive: checked manually at 360/390/412 px (T099); usability test with 3+ users planned |
| NF04 Fast load time | US12 | – | measured locally, see section 6 (PO: numbers not fixed) |
| C01 Ad-free | – | – | manual check of dependencies (no ad SDKs) |

Suite size: backend 112 tests (app 15, auth 11, products 12, openFoodFacts 13, diary 9, diary.api 14, profiles 8, profile.api 5, fasting 12, fasting.api 9, concurrency 3, openapi 1), frontend 86 tests (api 31, state 21, util 12, fasting 11, ui 11).

## 4. Known gaps and next steps

1. The camera scan and the recognition of nutrition labels (F02, US03, US04) are simulated and therefore not tested.
2. The fasting page is not connected to `/fasting` yet, and the profile is only loaded from the server on the profile page. Diary, history and profile are connected (T094–T097, T102) and were checked in the browser; there are no automated end-to-end tests.
3. The usability test with 3+ users (US18) is still open. The responsive check at 360/390/412 px is done (T099).
4. The load test covers up to 200 users on one computer. The 800 users the PO mentioned for an external server are not tested; NF03 only requires 2–3 users for the app itself.

## 5. Findings (bugs found by tests)

| # | Finding | Cause | Fix |
|---|---|---|---|
| 1 | `GET /diary?date=2026-02-30` and `/diary/totals` answered HTTP 500 | `Date.parse()` accepts impossible dates (rolls over), PostgreSQL rejects them | date is checked with a round trip (`isRealDay`) |
| 2 | `POST /intake` with `consumedAt: 5` or `2026-02-30T10:00:00Z` answered HTTP 500 | same lenient parsing, number accepted | `consumedAt` must be an ISO 8601 string with time zone |
| 3 | `POST /intake` with `productId` ≥ 2^31 answered HTTP 500 | value out of range for PostgreSQL `integer` | `productId` > 2147483647 → 400 |
| 4 | `POST /fasting` and `POST /fasting/end` with `2026-02-30T10:00:00Z` answered HTTP 500 (found before the merge, T103) | the fasting repository had its own timestamp check without the round trip | both repositories use `isValidTimestamp` from `utils/date.js` |

Regression tests: `diary.api.test.js` ("returns 400 for invalid input…", "…invalid dates", "…invalid periods"), `fasting.api.test.js` ("…invalid input, never 500", "…invalid time…").

## 6. Performance (T108, NF03, NF04)

Measured on 07.12.2026 on a development PC (Intel i9-10900, 32 GB RAM, Node 24). Backend, PostgreSQL (Docker) and test client ran on the same computer, so there is no network delay. The PO has not fixed target values; the proposal in the requirements is API p95 < 500 ms and app start < 2 s.

### API

`backend/scripts/load-test.js`: every user logs in and then calls the endpoints 20 times without a pause, all users at the same time. Values are p95 in ms (95 % of the requests were faster).

| Endpoint | 3 users | 50 users | 200 users |
|---|---|---|---|
| `GET /products?search=` | 5 | 65 | 337 |
| `POST /intake` | 6 | 85 | 446 |
| `GET /diary` | 4 | 43 | 224 |
| `GET /diary/totals` | 3 | 42 | 222 |
| `POST /auth/login` (all at the same moment) | 206 | 2442 | 9701 |
| Requests / errors | 243 / 0 | 4050 / 0 | 16200 / 0 |

- All app calls stay below 500 ms (p95), even with 200 users who never pause.
- Login is slow when many users log in at the same moment, because bcrypt is intentionally expensive (protection of the passwords). A single login takes about 0.2 s, and users stay logged in for 7 days.

Repeat the measurement (it writes test data, therefore the test database; in the folder `backend`):

```bash
npx cross-env NODE_ENV=test PORT=3100 node src/index.js   # first terminal
node scripts/load-test.js 50 20                           # second terminal: users, rounds
```

### Pages

Time until the page and its data from the API are loaded, 390 px width, 5 loads per page, files partly from the browser cache. Measured with the browser's Performance API.

| Page | Median (ms) | Slowest (ms) | Size without compression (KB) |
|---|---|---|---|
| `heute.html` | 17 | 34 | 56 |
| `produkte.html` | 16 | 22 | 198 |
| `verlauf.html` | 16 | 53 | 187 |
| `fasten.html` | 12 | 42 | 187 |
| `profil.html` | 15 | 23 | 184 |

The differences in size come mainly from the web fonts. On a phone with a mobile connection the times are longer; this can only be measured once the app is reachable from outside.
