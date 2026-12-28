/**
 * Integer minor-unit (paise/cents) currency helpers.
 *
 * Why minor units?
 * In JavaScript, floating-point math produces rounding bugs like:
 *   0.1 + 0.2 === 0.30000000000000004
 * By converting every rupee amount to integer paise (₹100.50 -> 10050),
 * additions and subtractions remain 100% exact.
 */

export const DEFAULT_CURRENCY = "INR";
export const MINOR_FACTOR = 100;

export function toMinorUnits(value) {
  if (typeof value === "string" && value.trim() === "") return 0;
  const num = Number(value);
  if (!Number.isFinite(num)) return 0;
  const sign = num < 0 ? -1 : 1;
  const abs = Math.abs(num);
  // Shifting the decimal exponent avoids IEEE-754 traps like 1.005 * 100 === 100.49999999999999
  const rounded = Math.round(Number(`${abs.toFixed(10)}e2`));
  return sign * rounded === 0 ? 0 : sign * rounded;
}

export function fromMinorUnits(minor) {
  const value = Number(minor || 0) / MINOR_FACTOR;
  return Object.is(value, -0) ? 0 : value;
}

export function roundMoney(value) {
  return fromMinorUnits(toMinorUnits(value));
}

export function addMoney(a, b) {
  return fromMinorUnits(toMinorUnits(a) + toMinorUnits(b));
}

export function subtractMoney(a, b) {
  return fromMinorUnits(toMinorUnits(a) - toMinorUnits(b));
}

/**
 * Multi-currency safety guard: never silently sum records in different currencies.
 */
export function assertSameCurrency(records, expectedCurrency = DEFAULT_CURRENCY) {
  for (const record of records) {
    const currency = record?.currency || expectedCurrency;
    if (currency !== expectedCurrency) {
      throw new Error(
        `Currency mismatch detected: expected ${expectedCurrency}, found ${currency}. Convert amounts before aggregating.`
      );
    }
  }
  return expectedCurrency;
}
