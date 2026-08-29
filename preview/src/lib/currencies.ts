/**
 * Currency registry.
 * Master Plan §3: architecture is multi-currency from day one — currencies are
 * data, never hardcoded UI. Adding a currency = adding an entry here.
 */

export interface Currency {
  code: string;
  name: string;
  symbol: string;
  precision: number;
  countries: string[];
  flag: string;
  /** corridors this currency can be converted to */
  convertibleTo: string[];
}

export const CURRENCIES: Record<string, Currency> = {
  USD: {
    code: "USD",
    name: "US Dollar",
    symbol: "$",
    precision: 2,
    countries: ["US"],
    flag: "🇺🇸",
    convertibleTo: ["EUR", "NGN", "GBP"],
  },
  EUR: {
    code: "EUR",
    name: "Euro",
    symbol: "€",
    precision: 2,
    countries: ["DE", "FR", "ES", "IT", "NL"],
    flag: "🇪🇺",
    convertibleTo: ["USD", "NGN", "GBP"],
  },
  NGN: {
    code: "NGN",
    name: "Nigerian Naira",
    symbol: "₦",
    precision: 2,
    countries: ["NG"],
    flag: "🇳🇬",
    convertibleTo: ["USD", "EUR", "GBP"],
  },
  GBP: {
    code: "GBP",
    name: "British Pound",
    symbol: "£",
    precision: 2,
    countries: ["GB"],
    flag: "🇬🇧",
    convertibleTo: ["USD", "EUR", "NGN"],
  },
};

/** Currency the demo exposes as "coming soon" — shown but not operable (§60). */
export const COMING_SOON = ["GBP"];

export function currency(code: string): Currency {
  return CURRENCIES[code] ?? CURRENCIES.USD;
}

export function supportedCodes(): string[] {
  return Object.keys(CURRENCIES).filter((c) => c !== "GBP");
}

/** Simulated mid-market rates. Deterministic base + gentle live drift. */
export const BASE_RATES: Record<string, number> = {
  "USD:EUR": 0.9214,
  "USD:NGN": 1546.2,
  "USD:GBP": 0.7842,
  "EUR:USD": 1.0854,
  "EUR:NGN": 1678.5,
  "EUR:GBP": 0.8512,
  "NGN:USD": 0.000647,
  "NGN:EUR": 0.000596,
  "NGN:GBP": 0.000507,
  "GBP:USD": 1.2752,
  "GBP:EUR": 1.1748,
  "GBP:NGN": 1971.4,
};

/** Live drift: ±0.35% around base, pseudo-random walk seeded by minute. */
export function liveRate(from: string, to: string, at: number = Date.now()): number {
  const key = `${from}:${to}`;
  const base = BASE_RATES[key] ?? 1;
  const bucket = Math.floor(at / 60_000);
  let h = (bucket * 2654435761) % 4294967296;
  h = (h ^ (h >>> 13)) * 1274126177;
  const jitter = (((h >>> 0) % 1000) / 1000 - 0.5) * 0.007;
  return base * (1 + jitter);
}
