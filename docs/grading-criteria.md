# Grading criteria – where to find what (T080)

Feedback of the PO meeting: the documentation should address the Moodle criteria explicitly. This list goes through every criterion and names the evidence and what is still open. Status: 07.12.2026, Sprint 5.

"PM tool" is the Excel workbook (sheet name in italics), "Word" is the project documentation.

Each main category (Solution, Process, Presentation) must be positive on its own, i.e. at least half of its points.

## Solution – 40 %

| Criterion | Weight | Evidence | Open |
|---|---|---|---|
| Functionality | 30 % | All functional requirements with status: PM tool *Requirements*. Tests per requirement: [test-plan.md](test-plan.md), section 3. REST API: `backend/openapi.yaml`, Swagger UI at `/api-docs` | Camera scan and label recognition are simulated (F02). Fasting page is not connected to the API (F07, F11). Warning thresholds not confirmed by the PO (F06) |
| Quality | 10 % | 100 % line, branch and function coverage of the measured files, checked in CI: [test-plan.md](test-plan.md), section 2. Bugs found by tests: section 5. Response and load times: section 6. Layers of the backend: [architecture.md](architecture.md) | Usability test with 3+ users (NF01, T109) |

### Functional requirements in detail

| Req | Status | Where in the app |
|---|---|---|
| F01 Select saved product | done | Products: search, favourites, recently used |
| F02 Scan nutritional facts | partly: barcode lookup is real, camera and label recognition are simulated | Products: "Scan" |
| F03 Save product in central DB | done, duplicates are rejected | Products: new product |
| F04 Calculate and save intake | done, amounts in grams | Products: add to diary |
| F05 Intake history | done | History: week and day |
| F06 Warnings | done, thresholds to be confirmed | Today, History, Profile |
| F07 Fasting timer | done in the browser; API exists, page not connected | Fasting |
| F08 User diary | done | Today |
| F09 Manual product entry | done | Products: enter manually |
| F10 External food database | done (Open Food Facts) | Products: barcode lookup |
| F11 Account and multi-device | diary and profile done, fasting timer only per browser | Login, all pages |

## Process – 40 %

| Criterion | Weight | Evidence | Open |
|---|---|---|---|
| Planning | 5 % | PM tool *Sprints* (goals, capacity, load), *Backlog*, *Board* | Goal of Sprint 5 and plan for Sprints 6–8; story points missing for many stories |
| Requirements Engineering | 10 % | PM tool *Requirements* (acceptance criteria, open questions, traceability to stories) and *Backlog*; questions and answers of the PO: [open-questions.md](open-questions.md) | Confirm F06 thresholds and the criteria for NF01, NF02, NF04 with the PO (T088) |
| Analysis and Design | 5 % | [architecture.md](architecture.md) (components, layers, data model), [decision-log.md](decision-log.md) (decisions with reasons and alternatives), [open-food-facts-mapping.md](open-food-facts-mapping.md); Word 4.4 (data model), 4.5 (user roles) | – |
| Implementation and Testing | 5 % | Git history with task IDs, pull requests, CI (`.github/workflows/ci.yml`), [test-plan.md](test-plan.md) | – |
| Teamwork | 5 % | PM tool *Team* (roles per sprint, hours per person), *Meetings*; authors of commits and pull requests | Roles of Sprint 5; pull requests have no reviews by other team members yet |
| Project Management | 5 % | PM tool *Tasks* (assignee, estimate, actual hours), *Dashboard*, *Meetings*, *Decisions*; Word chapter 5 (sprint protocols) | Reviews and retrospectives of Sprints 3 and 4 on *Meetings*; date of the PO meeting in November (11.11. or 20.11.); missing actual hours of T054 and T056 |
| Deployment | 5 % | Reproducible local setup: Docker Compose, migrations, demo data ([backend/README.md](../backend/README.md), [frontend/README.md](../frontend/README.md)); CI builds and tests every pull request from scratch | Clarify with the supervisor what is expected: documented local setup or a publicly reachable app (US13) |

## Presentation – 20 %

| Criterion | Weight | Evidence | Open |
|---|---|---|---|
| Presentation | 10 % | – | Slides, live demo with demo data, rehearsal; no tasks planned yet |
| Project Reflection | 10 % | Basis: retrospectives on PM tool *Sprints* and *Meetings*, [decision-log.md](decision-log.md), findings in [test-plan.md](test-plan.md) | Write the reflection (what went well, what did not, what we would change); no task planned yet |
