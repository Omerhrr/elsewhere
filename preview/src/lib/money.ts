/**
 * Money primitives.
 * Master Plan §74: "Never use floating-point arithmetic for financial values."
 * All amounts live as integer minor units (e.g. cents, kobo) with explicit
 * per-currency precision. Nothing in the app should ever do raw float math.
 */

export function toMinor(major: number, precision: number): number {
  return Math.round(major * Math.pow(10, precision));
}

export function fromMinor(minor: number, precision: number): number {
  return minor / Math.pow(10, precision);
}

export function formatAmount(
  minor: number,
  precision: number,
  opts?: { symbol?: string; sign?: boolean; grouped?: boolean }
): string {
  const { symbol, sign = false, grouped = true } = opts ?? {};
  const abs = Math.abs(minor);
  const p = Math.pow(10, precision);
  const intPart = Math.floor(abs / p);
  const fracPart = (abs % p).toString().padStart(precision, "0");
  const groupedInt = grouped
    ? intPart.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ",")
    : intPart.toString();
  const signChar = minor < 0 ? "−" : sign ? "+" : "";
  const sym = symbol ? `${symbol}` : "";
  return `${signChar}${sym}${groupedInt}${precision > 0 ? `.${fracPart}` : ""}`;
}

/** Multiply a minor-unit amount by a rate, respecting target precision. */
export function convertMinor(
  sourceMinor: number,
  rate: number,
  destPrecision: number
): number {
  return Math.round(sourceMinor * rate * Math.pow(10, destPrecision));
}

export function rateToString(rate: number): string {
  if (rate >= 100) return rate.toFixed(2);
  if (rate >= 1) return rate.toFixed(4);
  return rate.toFixed(6).replace(/0+$/, "").replace(/\.$/, "");
}

export function maskAccount(last4: string): string {
  return `•••• ${last4}`;
}
