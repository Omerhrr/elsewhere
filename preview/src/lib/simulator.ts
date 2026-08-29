/**
 * Simulator: stands in for the partner rails / payment partners / card network
 * described in the Master Plan (§9.6, §27, §83–87). Outcomes are weighted to
 * demonstrate every honest financial state: completed, pending, UNKNOWN, failed.
 * The first transaction a new user makes always completes cleanly (§81).
 */

import type { TimelineStep, TxType } from "./types";

export function rid(prefix: string): string {
  return `${prefix}_${Math.random().toString(36).slice(2, 8)}${Date.now().toString(36).slice(-4)}`;
}

export interface Outcome {
  kind: "completed" | "pending" | "unknown" | "failed";
  /** ms until final resolution from creation */
  resolveInMs: number;
  failureReason?: string;
}

const rand = () => Math.random();

/** Partner-rail outcome for a send/payout. */
export function sendOutcome(isFirstTransaction: boolean): Outcome {
  if (isFirstTransaction) {
    return { kind: "completed", resolveInMs: 2600 + rand() * 1200 };
  }
  const r = rand();
  if (r < 0.62) return { kind: "completed", resolveInMs: 2400 + rand() * 2200 };
  if (r < 0.78)
    return { kind: "pending", resolveInMs: 9000 + rand() * 6000 };
  if (r < 0.88)
    return { kind: "unknown", resolveInMs: 14000 + rand() * 8000 };
  return {
    kind: "failed",
    resolveInMs: 3200 + rand() * 2000,
    failureReason: "The receiving bank rejected the instruction. Your available balance has been restored.",
  };
}

export function depositOutcome(method: string): Outcome {
  if (method === "card") return { kind: "completed", resolveInMs: 2200 + rand() * 1500 };
  if (method === "bank") return { kind: "pending", resolveInMs: 12000 + rand() * 6000 };
  return { kind: "completed", resolveInMs: 3000 + rand() * 2500 };
}

export function withdrawOutcome(): Outcome {
  const r = rand();
  if (r < 0.7) return { kind: "completed", resolveInMs: 3000 + rand() * 2500 };
  if (r < 0.9) return { kind: "pending", resolveInMs: 10000 + rand() * 5000 };
  return { kind: "unknown", resolveInMs: 15000 };
}

export function cardPurchaseOutcome(): Outcome {
  const r = rand();
  if (r < 0.78) return { kind: "completed", resolveInMs: 2500 + rand() * 2500 };
  if (r < 0.94) return { kind: "pending", resolveInMs: 8000 + rand() * 6000 };
  return { kind: "unknown", resolveInMs: 16000 };
}

export function txTimeline(type: TxType, now: number): TimelineStep[] {
  switch (type) {
    case "send":
    case "withdraw":
      return [
        { label: "Created", state: "done", at: now },
        { label: "Risk checked", state: "done", at: now },
        { label: "Authorized", state: "active" },
        { label: "Processed", state: "queued" },
        { label: "Settled", state: "queued" },
      ];
    case "deposit":
      return [
        { label: "Created", state: "done", at: now },
        { label: "Funding source authorized", state: "done", at: now },
        { label: "Awaiting partner confirmation", state: "active" },
        { label: "Credited", state: "queued" },
      ];
    case "convert":
      return [
        { label: "Quote accepted", state: "done", at: now },
        { label: "Ledger entries posted", state: "active" },
        { label: "Completed", state: "queued" },
      ];
    case "card":
      return [
        { label: "Authorized", state: "done", at: now },
        { label: "Held on balance", state: "done", at: now },
        { label: "Capture", state: "active" },
        { label: "Settled", state: "queued" },
      ];
    case "merchant":
      return [
        { label: "Merchant identified", state: "done", at: now },
        { label: "Authorized", state: "done", at: now },
        { label: "Processed", state: "active" },
        { label: "Settled", state: "queued" },
      ];
    default:
      return [
        { label: "Created", state: "done", at: now },
        { label: "Processed", state: "active" },
        { label: "Completed", state: "queued" },
      ];
  }
}

/* ---------------- demo entity seeds ---------------- */

export const DEMO_RECIPIENTS = [
  {
    name: "Amara Obi",
    kind: "bank" as const,
    currency: "NGN",
    bank: "GTBank",
    last4: "8291",
    detail: "NGN bank account •••• 8291",
  },
  {
    name: "Daniel Reyes",
    kind: "bank" as const,
    currency: "EUR",
    bank: "Santander",
    last4: "4402",
    detail: "EUR bank account •••• 4402",
  },
  {
    name: "Maya Chen",
    kind: "elsewhere" as const,
    currency: "USD",
    bank: "Elsewhere",
    last4: "1188",
    detail: "Elsewhere user · @mayachen",
  },
  {
    name: "Tunde Bakare",
    kind: "mobile_money" as const,
    currency: "NGN",
    bank: "OPay",
    last4: "6634",
    detail: "Mobile money · +234 •• 882",
  },
];

export const DEMO_MERCHANTS = [
  { name: "Breeze Mart", category: "Groceries", currency: "USD" },
  { name: "Lagos Coffee Co.", category: "Cafés", currency: "NGN" },
  { name: "Aurora Hotels", category: "Travel", currency: "USD" },
  { name: "Metro Transit", category: "Transport", currency: "EUR" },
  { name: "Nova Electronics", category: "Electronics", currency: "USD" },
  { name: "Sahara Bistro", category: "Restaurants", currency: "EUR" },
];

export const QR_MERCHANTS = [
  { name: "Osborn Pharmacy", currency: "NGN", amount: 1250000 },
  { name: "Ridgeway Books", currency: "USD", amount: 2450 },
  { name: "Casa Verde Restaurant", currency: "EUR", amount: 6400 },
];

/* ---------------- fee model (§62–63: disclosed pre-confirmation) ---------------- */

export interface FeeModel {
  transferPct: number;
  transferMin: Record<string, number>; // minor
  fxMarkupPct: number;
  depositCardPct: number;
  withdrawFlat: Record<string, number>;
  cardFxPct: number;
}

export const FEES: FeeModel = {
  transferPct: 0.004,
  transferMin: { USD: 50, EUR: 45, NGN: 50000 },
  fxMarkupPct: 0.0045,
  depositCardPct: 0.015,
  withdrawFlat: { USD: 150, EUR: 140, NGN: 1000 },
  cardFxPct: 0.008,
};

export function transferFee(amount: number, currency: string): number {
  const min = FEES.transferMin[currency] ?? 50;
  return Math.max(Math.round(amount * FEES.transferPct), min);
}

export function depositFee(amount: number, method: string): number {
  return method === "card" ? Math.round(amount * FEES.depositCardPct) : 0;
}

export function withdrawFee(currency: string): number {
  return FEES.withdrawFlat[currency] ?? 150;
}

/* ---------------- LP pools ---------------- */

import type { LPPool } from "./types";

export const LP_POOLS: LPPool[] = [
  {
    id: "pool_usd",
    currency: "USD",
    name: "USD Corridor Pool",
    utilization: 0.61,
    tvl: 4_820_000_00,
    indicativeYield: 0.092,
    status: "open",
    genesisShare: 0.38,
  },
  {
    id: "pool_ngn",
    currency: "NGN",
    name: "NGN Corridor Pool",
    utilization: 0.74,
    tvl: 1_240_000_000_00,
    indicativeYield: 0.141,
    status: "open",
    genesisShare: 0.22,
  },
  {
    id: "pool_eur",
    currency: "EUR",
    name: "EUR Corridor Pool",
    utilization: 0.97,
    tvl: 2_100_000_00,
    indicativeYield: 0.071,
    status: "at_capacity",
    genesisShare: 0.44,
  },
];

export const LP_LEARN_STEPS = [
  {
    title: "Liquidity powers every transfer",
    body: "When someone sends or converts money on Elsewhere, pooled liquidity completes the transaction instantly. As a Liquidity Provider, your capital is pooled per currency and used to serve those corridors.",
  },
  {
    title: "You earn from real usage",
    body: "The pool earns fees from conversions and transfers. After applicable costs and adjustments, earnings are shared pro-rata across providers in the pool. Indicative yields are historical, not guaranteed.",
  },
  {
    title: "This is different from your balance",
    body: "LP capital is not an ordinary account balance. It is committed to the pool, it carries utilization and withdrawal-availability risk, and it can lose value in stress scenarios.",
  },
  {
    title: "Withdrawals respect pool liquidity",
    body: "You can request withdrawal any time. If the pool has free liquidity, it settles immediately. If utilization is high, your request queues until liquidity frees up. You always see where your request stands.",
  },
];

export const DISPUTE_CATEGORIES = [
  "I don't recognize this",
  "Wrong amount",
  "Cash not received",
  "Merchant dispute",
  "Duplicate charge",
  "Other",
];

export const SUPPORT_TOPICS = [
  {
    topic: "A transaction looks wrong",
    self: "Open the transaction in Activity, tap “Report a problem”. A dispute case is created with the transaction attached automatically.",
    requiresTxn: true,
  },
  {
    topic: "My transfer is taking long",
    self: "Transfers showing “Processing” or “Pending” are with the payment partner. You don’t need to retry — retrying can create a duplicate payment. We reconcile automatically.",
    requiresTxn: true,
  },
  {
    topic: "I can't access my account",
    self: "Use “Forgot access” on the sign-in screen. Identity verification is required; some capabilities stay limited until risk checks clear.",
    requiresTxn: false,
  },
  {
    topic: "Verification needs information",
    self: "Open Profile → Verification to see exactly what is needed. Most reviews complete within one business day.",
    requiresTxn: false,
  },
  {
    topic: "Card lost or compromised",
    self: "Freeze the card immediately from the Cards tab, then request a replacement. Freezing blocks new authorizations instantly.",
    requiresTxn: false,
  },
];
