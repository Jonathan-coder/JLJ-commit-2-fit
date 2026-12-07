# Mapping Open Food Facts → `products` (T062)

Specification for the food-database client (T055, US16). If a scanned barcode is not in our database,
the backend looks it up in Open Food Facts (OFF), maps the values and stores the product.

> Implemented in `backend/src/services/openFoodFacts.js` (T055). The field names were checked against live responses on 07.12.2026.

## Request
`GET https://world.openfoodfacts.org/api/v2/product/{barcode}.json?fields=code,product_name,brands,nutriments`

- Send a custom `User-Agent` (e.g. `Commit2Fit/1.0 (FH Technikum Wien student project)`), as requested by OFF.
- `status = 1` → product found; `status = 0` → not found → frontend offers manual entry (F09).

## Mapping (all nutrition values per 100 g)

| `products` column | OFF field | Rule |
|---|---|---|
| `barcode` | – | the scanned barcode, so the next scan finds it in our database (8–14 digits, same check as POST /products) |
| `name` | `product_name` | trim; if empty → not importable, manual entry |
| `brand` | `brands` | first brand before the first comma; may be empty |
| `kcal` | `nutriments["energy-kcal_100g"]` | if missing: `nutriments["energy-kj_100g"]` / 4.184, rounded to 1 decimal |
| `protein` | `nutriments.proteins_100g` | required |
| `carbs` | `nutriments.carbohydrates_100g` | required |
| `fat` | `nutriments.fat_100g` | required |
| `source` | – | always `openfoodfacts` |
| `external_id` | `code` | OFF normalises barcodes (`049000028911` → `0049000028911`); both forms lead to the same product |
| `created_by` | – | user who scanned the product |

## Missing or invalid values
- If kcal (also not via kJ) or one of protein/carbs/fat is missing, negative or implausible (more than 900 kcal or 100 g per 100 g), the product is **not saved automatically**. `GET /products/:barcode` answers 404 with the values found as `suggestion`. The frontend shows the values it found and the user completes them (manual entry, `source = manual`).
- If OFF is not reachable or needs more than 4 seconds, the answer is a normal 404 and the user enters the product manually.
- Values are rounded to 2 decimals (column type `NUMERIC(8,2)`).
- Duplicates are impossible: `barcode` is UNIQUE and `(source, external_id)` is unique.
