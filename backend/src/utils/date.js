// T054: helpers for calendar days. A "day" is a calendar day in Europe/Vienna (see diary views).
const VIENNA_DAY = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Europe/Vienna",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

/** Today in Vienna as YYYY-MM-DD. */
export function todayInVienna(now = new Date()) {
  return VIENNA_DAY.format(now);
}

const DAY_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const TIMESTAMP_REGEX = /^(\d{4}-\d{2}-\d{2})T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:\d{2})$/;

// Date.parse() is lenient (it accepts 2026-02-30 and rolls it over to 2 March), but PostgreSQL rejects
// such a date with an error that would end up as HTTP 500. So the date is checked with a round trip.
export function isRealDay(day) {
  if (typeof day !== "string" || !DAY_REGEX.test(day)) return false;
  const parsed = new Date(`${day}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === day;
}

/** ISO 8601 date-time with time zone, e.g. 2026-11-10T07:30:00+01:00 or ...Z */
export function isValidTimestamp(value) {
  if (typeof value !== "string") return false;
  const match = TIMESTAMP_REGEX.exec(value);
  return match !== null && isRealDay(match[1]) && !Number.isNaN(Date.parse(value));
}
