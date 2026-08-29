/** Money formatting — integer minor units with explicit precision (§74). */
import { ApplicationSettings } from '@nativescript/core'

export interface CurrencyInfo {
  code: string
  name: string
  symbol: string
  precision: number
  flag: string
}

export const CURRENCIES: Record<string, CurrencyInfo> = {
  USD: { code: 'USD', name: 'US Dollar', symbol: '$', precision: 2, flag: '🇺🇸' },
  EUR: { code: 'EUR', name: 'Euro', symbol: '€', precision: 2, flag: '🇪🇺' },
  NGN: { code: 'NGN', name: 'Nigerian Naira', symbol: '₦', precision: 2, flag: '🇳🇬' },
  GBP: { code: 'GBP', name: 'British Pound', symbol: '£', precision: 2, flag: '🇬🇧' },
}

const USD_PER: Record<string, number> = { USD: 1, EUR: 1.0854, NGN: 0.000647, GBP: 1.2752 }

export function fmt(minor: number, code: string, sign = false): string {
  const c = CURRENCIES[code] ?? CURRENCIES.USD
  const abs = Math.abs(minor)
  const intPart = Math.floor(abs / 10 ** c.precision)
  const frac = (abs % 10 ** c.precision).toString().padStart(c.precision, '0')
  const grouped = intPart.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',')
  const s = minor < 0 ? '−' : sign ? '+' : ''
  return `${s}${c.symbol}${grouped}.${frac}`
}

export function totalUSD(accounts: { currency: string; available: number; held: number; pending: number; status: string }[]): number {
  return accounts.reduce((acc, a) =>
    a.status === 'coming_soon' ? acc : acc + Math.round((a.available + a.held + a.pending) * (USD_PER[a.currency] ?? 1)), 0)
}

/** Server-authoritative poll loop — the store re-syncs from the API (§73). */
export function startPolling(fn: () => void, ms = 3000): () => void {
  fn()
  const id = setInterval(fn, ms)
  ApplicationSettings.setNumber('ew_poll_hint', ms)
  return () => clearInterval(id)
}
