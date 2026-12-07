// T055: client for the external food database Open Food Facts (OFF), US16, F10.
// Field mapping: docs/open-food-facts-mapping.md (T062).
const BASE_URL = "https://world.openfoodfacts.org/api/v2/product";
const FIELDS = "code,product_name,brands,nutriments";
const USER_AGENT = "Commit2Fit/1.0 (FH Technikum Wien student project)";
const TIMEOUT_MS = 4000;
const KJ_PER_KCAL = 4.184;
// Upper limits per 100 g: pure fat has 900 kcal. Higher values are typing errors in the OFF data.
const MAX_KCAL = 900;
const MAX_GRAMS = 100;

function text(value) {
  return typeof value === "string" ? value.trim() : "";
}

// A plausible value rounded to 2 decimals (column type NUMERIC(8,2)), otherwise null.
function nutrient(value, max) {
  if (typeof value !== "number" || !(value >= 0 && value <= max)) return null;
  return Math.round(value * 100) / 100;
}

function energy(nutriments) {
  const kcal = nutrient(nutriments["energy-kcal_100g"], MAX_KCAL);
  if (kcal !== null) return kcal;
  const kj = nutrient(nutriments["energy-kj_100g"], MAX_KCAL * KJ_PER_KCAL);
  return kj === null ? null : Math.round((kj / KJ_PER_KCAL) * 10) / 10;
}

/** OFF product -> our field names. Missing or implausible values are null. */
export function mapOffProduct(barcode, off) {
  const nutriments = off.nutriments ?? {};
  return {
    barcode,
    externalId: text(off.code) || barcode,
    name: text(off.product_name) || null,
    brand: text(text(off.brands).split(",")[0]) || null,
    kcal: energy(nutriments),
    protein: nutrient(nutriments.proteins_100g, MAX_GRAMS),
    carbs: nutrient(nutriments.carbohydrates_100g, MAX_GRAMS),
    fat: nutrient(nutriments.fat_100g, MAX_GRAMS),
  };
}

/** True if all required values are there, so the product can be saved without the user. */
export function isComplete(product) {
  return [product.name, product.kcal, product.protein, product.carbs, product.fat].every((value) => value !== null);
}

/**
 * Look up a barcode in OFF. Returns the mapped product or null if OFF does not know it.
 * If OFF is down or too slow the result is also null: the user can still enter the product manually.
 */
export async function fetchOffProduct(barcode) {
  try {
    const response = await fetch(`${BASE_URL}/${barcode}.json?fields=${FIELDS}`, {
      headers: { "User-Agent": USER_AGENT, Accept: "application/json" },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (response.status === 404) return null;
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const body = await response.json();
    return body.status === 1 ? mapOffProduct(barcode, body.product) : null;
  } catch (error) {
    console.warn(`Open Food Facts lookup failed for ${barcode}: ${error.message}`);
    return null;
  }
}
