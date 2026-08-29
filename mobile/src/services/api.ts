/**
 * Elsewhere API service — talks to the FastAPI backend.
 * The endpoint lives in ./config.ts (see scripts/mobile_connect.sh to set it).
 */
import { ApplicationSettings } from '@nativescript/core'
import { API_BASE_URL } from './config'

export const BASE_URL = API_BASE_URL

const TOKEN_KEY = 'ew_token'

export class ApiError extends Error {
  status: number
  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

export function token(): string {
  return ApplicationSettings.getString(TOKEN_KEY, '')
}

export function setToken(t: string): void {
  ApplicationSettings.setString(TOKEN_KEY, t)
}

export function clearToken(): void {
  ApplicationSettings.remove(TOKEN_KEY)
}

async function req<T>(method: string, path: string, body?: unknown, idemKey?: string): Promise<T> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' }
  const t = token()
  if (t) headers['Authorization'] = `Bearer ${t}`
  if (idemKey) headers['Idempotency-Key'] = idemKey

  const res = await fetch(`${BASE_URL}/api${path}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new ApiError(res.status, (data as { detail?: string }).detail ?? `Request failed (${res.status})`)
  return data as T
}

/* ---------------- types ---------------- */

export interface Account { id: string; currency: string; available: number; held: number; pending: number; status: string }
export interface Step { label: string; state: 'done' | 'active' | 'queued' | 'failed'; at?: number; note?: string }
export interface Fx { from_currency: string; to_currency: string; rate: number; source_amount: number; dest_amount: number }
export interface Txn {
  id: string; type: string; status: string; direction: string
  amount: number; currency: string; fee: number
  counterparty: string; counterparty_detail?: string; reference: string
  note?: string; fx?: Fx; funding_currency?: string; card_id?: string
  category?: string; linked_txn_id?: string; failure_reason?: string
  created_at: number; completed_at?: number; timeline: Step[]
}
export interface Quote { id: string; src: string; dst: string; rate: number; source_amount: number; dest_amount: number; fee: number; created_at: number; expires_at: number }
export interface Recipient { id: string; name: string; kind: string; currency: string; detail: string; last4: string; bank?: string; verified: boolean; avatar_hue: number }
export interface Card {
  id: string; label: string; kind: string; last4: string; expiry: string; cvv: string
  status: string; currency: string; frozen: boolean; wallet_added: boolean; created_at: number
  controls: { online: boolean; atm: boolean; contactless: boolean; international: boolean; monthly_limit: number }
  shipping?: { courier: string; eta: number; status?: string; steps: Step[] } | null
}
export interface Notif { id: string; category: string; title: string; body: string; created_at: number; read: boolean; txn_id?: string }
export interface Device { id: string; name: string; platform: string; last_active: number; location: string; trusted: boolean; current: boolean }
export interface Case { id: string; subject: string; category: string; status: string; created_at: number; txn_id?: string; updates: { at: number; text: string; by: string }[] }
export interface Dispute {
  id: string; txn_id: string; category: string; category_label: string; description: string
  status: string; created_at: number
  updates: { at: number; text: string; by: string }[]
  transaction?: { id: string; reference: string; counterparty: string; amount: number; currency: string; amount_label: string; status: string; created_at: number } | null
}
export interface Pool { id: string; currency: string; name: string; utilization: number; tvl: number; indicative_yield: number; status: string; genesis_share: number }
export interface LPPosition { id: string; pool_id: string; currency: string; principal: number; earned: number; unrealized: number; status: string; created_at: number }
export interface LPTransaction { id: string; position_id: string; type: string; amount: number; status: string; created_at: number; note?: string }
export interface Limit { id: string; kind: string; label: string; used: number; cap: number; currency: string; resets: string }
export interface Me {
  profile: {
    first_name: string; last_name: string; email: string; phone: string
    country: string; flag: string; verification: string; kyc_tier: number
    lp_onboarded: boolean; incident_mode: boolean; restricted_mode: boolean
  }
  security: { passcode_set: boolean; biometrics: boolean }
  limits: Limit[]
  home_state: string
  unread_notifications: number
}

/* ---------------- endpoints (mirrors backend contract §96) ---------------- */

export const api = {
  register: (b: { email: string; password: string; first_name: string; last_name: string; with_demo_funds: boolean }) =>
    req<{ access_token: string }>('POST', '/auth/register', b),
  login: (b: { email: string; password: string }) => req<{ access_token: string }>('POST', '/auth/login', b),

  me: () => req<Me>('GET', '/me'),
  submitVerification: () => req<{ verification: string }>('POST', '/me/verification'),
  patchSecurity: (b: { passcode_set?: boolean; biometrics?: boolean }) => req<Me['security']>('PATCH', '/me/security', b),
  devices: () => req<{ devices: Device[] }>('GET', '/me/devices'),
  revokeDevice: (id: string) => req<{ ok: boolean }>('DELETE', `/me/devices/${id}`),

  accounts: () => req<{ accounts: Account[] }>('GET', '/accounts'),
  txns: (filter?: string, q?: string) =>
    req<{ transactions: Txn[] }>('GET', `/transactions?${filter ? `filter=${filter}&` : ''}${q ? `q=${encodeURIComponent(q)}` : ''}`),
  txn: (id: string) => req<Txn>('GET', `/transactions/${id}`),

  sendPlan: (b: { recipient_id: string; src: string; dst: string; amount: number }) => req<Quote>('POST', '/sends/plan', b),
  send: (b: { quote_id: string; recipient_id: string; note?: string }, idem?: string) => req<Txn>('POST', '/sends', b, idem),
  convertPlan: (b: { src: string; dst: string; amount: number }) => req<Quote>('POST', '/converts/plan', b),
  convert: (quote_id: string) => req<Txn>('POST', '/converts', { quote_id }),
  deposit: (b: { currency: string; amount: number; method: string }) => req<Txn>('POST', '/deposits', b),
  withdraw: (b: { currency: string; amount: number }) => req<Txn>('POST', '/withdrawals', b),
  incoming: (b: { currency: string; amount: number }) => req<Txn>('POST', '/incoming', b),
  paymentRequest: (b: { name: string; currency: string; amount: number }) => req<{ reference: string; link: string }>('POST', '/payment-requests', b),

  recipients: () => req<{ recipients: Recipient[] }>('GET', '/recipients'),
  addRecipient: (b: Omit<Recipient, 'id' | 'verified' | 'avatar_hue'>) => req<Recipient>('POST', '/recipients', b),

  cards: () => req<{ cards: Card[] }>('GET', '/cards'),
  virtualCard: () => req<Card>('POST', '/cards/virtual'),
  physicalCard: (label: string) => req<Card>('POST', '/cards/physical', { label }),
  activateCard: (id: string) => req<{ ok: boolean }>('POST', `/cards/${id}/activate`),
  freezeCard: (id: string) => req<{ ok: boolean }>('POST', `/cards/${id}/freeze`),
  unfreezeCard: (id: string) => req<{ ok: boolean }>('POST', `/cards/${id}/unfreeze`),
  patchControl: (id: string, key: string, value: boolean | number) => req<{ ok: boolean }>('PATCH', `/cards/${id}/controls`, { key, value }),
  wallet: (id: string) => req<{ ok: boolean }>('POST', `/cards/${id}/wallet`),
  replaceCard: (id: string, reason: string) => req<{ ok: boolean }>('POST', `/cards/${id}/replace`, { reason }),
  purchaseSim: (id: string) => req<Txn>('POST', `/cards/${id}/purchase-sim`),
  holdSim: (id: string) => req<Txn>('POST', `/cards/${id}/hold-sim`),
  refundSim: (txnId: string) => req<Txn>('POST', `/transactions/${txnId}/refund-sim`),

  qrMerchants: () => req<{ merchants: { index: number; name: string; currency: string; preset_amount: number }[] }>('GET', '/merchant/qr'),
  qrPay: (b: { merchant_index: number; amount: number; funding_currency: string }) => req<Txn>('POST', '/merchant/qr/pay', b),
  links: () => req<{ links: { index: number; name: string; currency: string; amount: number }[] }>('GET', '/merchant/links'),
  linkPay: (b: { link_index: number; funding_currency: string }) => req<Txn>('POST', '/merchant/link/pay', b),

  lpOnboarding: () => req<{ ok: boolean }>('POST', '/lp/onboarding'),
  pools: () => req<{ pools: Pool[] }>('GET', '/lp/pools'),
  lpPositions: () => req<{ positions: LPPosition[] }>('GET', '/lp/positions'),
  lpTxns: () => req<{ transactions: LPTransaction[] }>('GET', '/lp/transactions'),
  lpDeposit: (b: { pool_id: string; amount: number }) => req<LPPosition>('POST', '/lp/positions', b),
  lpWithdraw: (b: { position_id: string; amount: number }) => req<LPTransaction>('POST', '/lp/withdrawals', b),

  notifications: () => req<{ notifications: Notif[]; unread: number }>('GET', '/notifications'),
  markRead: (id?: string) => req<{ ok: boolean }>('POST', '/notifications/read', { id: id ?? null }),

  cases: () => req<{ cases: Case[] }>('GET', '/support/cases'),
  openCase: (b: { subject: string; category: string; txn_id?: string }) => req<Case>('POST', '/support/cases', b),

  disputes: () => req<{ disputes: Dispute[] }>('GET', '/disputes'),
  dispute: (id: string) => req<Dispute>('GET', `/disputes/${id}`),
  openDispute: (b: { txn_id: string; category: string; description: string }) => req<Dispute>('POST', '/disputes', b),
  disputeMessage: (id: string, text: string) => req<Dispute>('POST', `/disputes/${id}/messages`, { text }),
  cancelDispute: (id: string) => req<Dispute>('POST', `/disputes/${id}/cancel`),
}
