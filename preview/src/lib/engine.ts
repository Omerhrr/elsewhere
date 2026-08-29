"use client";

/**
 * Elsewhere simulated Money Engine.
 *
 * Implements the Master Plan invariants (§88) as far as a client prototype can:
 *  - The store is the ledger: the ONLY way balances change is through engine actions.
 *  - Every financial request carries an idempotency key; duplicates are collapsed.
 *  - UNKNOWN is a real state; timeouts never resolve to "failed" silently.
 *  - Quotes carry explicit expiry; execution against expired quotes is refused.
 *  - Historical transactions are immutable; corrections are new events.
 *  - LP positions live separately from ordinary balances.
 *
 * Progression is deadline-based and re-derivable from persisted timestamps,
 * so a refresh reconciles to the same state (§73: cached ≠ authoritative,
 * the client re-syncs — here, the tick() sweep plays that role).
 */

import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";
import {
  Account,
  AppNotification,
  AppState,
  Card,
  Device,
  EngineTrace,
  HomeState,
  Limit,
  NotificationCategory,
  Quote,
  Recipient,
  SupportCase,
  TimelineStep,
  Transaction,
  TxStatus,
  TxType,
} from "./types";
import {
  CURRENCIES,
  COMING_SOON,
  currency as cur,
  liveRate,
} from "./currencies";
import { convertMinor, formatAmount } from "./money";
import {
  DEMO_MERCHANTS,
  DEMO_RECIPIENTS,
  FEES,
  LP_POOLS,
  cardPurchaseOutcome,
  depositOutcome,
  rid,
  sendOutcome,
  transferFee,
  txTimeline,
  withdrawOutcome,
} from "./simulator";

const HOUR = 3_600_000;
const DAY = 24 * HOUR;

/* ------------------------------------------------------------------ */
/* seed helpers                                                        */
/* ------------------------------------------------------------------ */

function emptyAccounts(): Account[] {
  const list: Account[] = ["USD", "EUR", "NGN"].map((c) => ({
    id: `acct_${c}`,
    currency: c,
    available: 0,
    held: 0,
    pending: 0,
    status: "active",
  }));
  for (const c of COMING_SOON) {
    list.push({
      id: `acct_${c}`,
      currency: c,
      available: 0,
      held: 0,
      pending: 0,
      status: "coming_soon",
    });
  }
  return list;
}

function seedDevices(): Device[] {
  const now = Date.now();
  return [
    {
      id: rid("dev"),
      name: "iPhone 15 Pro",
      platform: "iOS 18.5",
      lastActive: now,
      location: "Lagos, NG",
      trusted: true,
      current: true,
    },
    {
      id: rid("dev"),
      name: "Windows PC",
      platform: "Edge · Windows 11",
      lastActive: now - 2 * DAY,
      location: "Lagos, NG",
      trusted: true,
      current: false,
    },
  ];
}

function seedLimits(): Limit[] {
  return [
    { kind: "daily_send", label: "Daily sending", used: 0, cap: 1_000_000_00, currency: "USD", resets: "Resets 00:00 daily" },
    { kind: "monthly", label: "Monthly volume", used: 0, cap: 5_000_000_00, currency: "USD", resets: "Resets Sep 1" },
    { kind: "card", label: "Card spending", used: 0, cap: 500_000_00, currency: "USD", resets: "Resets monthly" },
    { kind: "atm", label: "ATM withdrawal", used: 0, cap: 100_000_00, currency: "USD", resets: "Resets daily" },
    { kind: "conversion", label: "Conversion", used: 0, cap: 2_000_000_00, currency: "USD", resets: "Resets daily" },
  ];
}

function seedRecipients(): Recipient[] {
  return DEMO_RECIPIENTS.map((r) => ({
    id: rid("rcp"),
    name: r.name,
    kind: r.kind,
    currency: r.currency,
    detail: r.detail,
    last4: r.last4,
    bank: r.bank,
    verified: true,
    createdAt: Date.now() - 3 * DAY,
    avatarHue: Math.floor(Math.random() * 360),
  }));
}

function seedNotifPrefs(): AppState["notifPrefs"] {
  const cats: NotificationCategory[] = ["money", "security", "cards", "payments", "lp", "account", "system"];
  return Object.fromEntries(
    cats.map((c) => [c, { push: true, email: c !== "payments", sms: c === "security" }])
  ) as AppState["notifPrefs"];
}

/* ------------------------------------------------------------------ */
/* navigation (ephemeral)                                              */
/* ------------------------------------------------------------------ */

export type Route =
  | { screen: "home" }
  | { screen: "account"; currency: string }
  | { screen: "send" }
  | { screen: "receive" }
  | { screen: "convert" }
  | { screen: "add-money" }
  | { screen: "withdraw" }
  | { screen: "recipients" }
  | { screen: "add-recipient" }
  | { screen: "activity" }
  | { screen: "txn"; id: string }
  | { screen: "search" }
  | { screen: "cards" }
  | { screen: "card"; id: string }
  | { screen: "card-new"; kind: "virtual" | "physical" }
  | { screen: "merchant" }
  | { screen: "profile" }
  | { screen: "verification" }
  | { screen: "security" }
  | { screen: "notifications" }
  | { screen: "notif-prefs" }
  | { screen: "limits" }
  | { screen: "support" }
  | { screen: "case"; id: string }
  | { screen: "legal" }
  | { screen: "lp" }
  | { screen: "lp-onboarding" }
  | { screen: "lp-pools" }
  | { screen: "lp-deposit"; poolId: string }
  | { screen: "lp-position"; positionId: string }
  | { screen: "lp-withdraw"; positionId: string };

export type Tab = "home" | "payments" | "cards" | "activity" | "profile";

export type Sheet =
  | { kind: "confirm-send"; txnId: string }
  | { kind: "confirm-convert"; quoteId: string }
  | { kind: "confirm-deposit"; planJson: string }
  | { kind: "confirm-withdraw"; planJson: string }
  | { kind: "auth-step-up"; action: string; payloadJson: string }
  | { kind: "qr-amount"; merchantIndex: number }
  | { kind: "pay-link"; linkIndex: number }
  | null;

export interface ToastMsg {
  id: string;
  title: string;
  desc?: string;
  kind: "ok" | "info" | "warn" | "error";
}

/* ------------------------------------------------------------------ */
/* store                                                              */
/* ------------------------------------------------------------------ */

interface EngineStore extends AppState {
  /* ephemeral ui */
  hydrated: boolean;
  tab: Tab;
  stack: Route[];
  sheet: Sheet;
  toast: ToastMsg | null;

  /* ui actions */
  setHydrated: (v: boolean) => void;
  setTab: (t: Tab) => void;
  go: (r: Route) => void;
  back: () => void;
  resetToTab: () => void;
  openSheet: (s: Sheet) => void;
  closeSheet: () => void;
  showToast: (t: Omit<ToastMsg, "id">) => void;
  clearToast: () => void;

  /* engine */
  tick: (now: number) => void;

  /* onboarding (§80) */
  createAccount: (p: { firstName: string; lastName: string; email: string; country: string; flag: string; withDemoFunds: boolean }) => void;
  setPasscode: () => void;
  toggleBiometrics: () => void;
  submitVerification: () => void;

  /* money */
  createSendPlan: (p: { recipientId: string; from: string; to: string; amount: number }) => Quote;
  executeSend: (p: { quoteId: string; recipientId: string; note?: string }) => string | null;
  simulateIncoming: (p: { from: string; currency: string; amount: number }) => void;
  createPaymentRequest: (p: { name: string; currency: string; amount: number }) => AppNotification;
  createQuote: (p: { from: string; to: string; amount: number }) => Quote;
  executeConvert: (quoteId: string) => void;
  deposit: (p: { currency: string; amount: number; method: string }) => string;
  withdraw: (p: { currency: string; amount: number }) => string;

  /* recipients */
  addRecipient: (p: Omit<Recipient, "id" | "createdAt" | "avatarHue" | "verified">) => string;

  /* cards */
  createVirtualCard: () => void;
  orderPhysicalCard: (p: { label: string }) => void;
  activateCard: (id: string) => void;
  toggleFreeze: (id: string) => void;
  setCardControl: (id: string, key: keyof Card["controls"], value: boolean | number) => void;
  addToWallet: (id: string) => void;
  simulateCardPurchase: (id: string) => void;
  simulateHotelHold: (id: string) => void;
  refundCardTxn: (txnId: string) => void;
  replaceCard: (id: string, reason: string) => void;

  /* merchant */
  payQR: (p: { merchantIndex: number; amount: number; fundingCurrency: string }) => void;
  payLink: (p: { linkIndex: number; fundingCurrency: string }) => void;

  /* LP */
  lpCompleteOnboarding: () => void;
  lpDeposit: (p: { poolId: string; amount: number }) => void;
  lpRequestWithdrawal: (p: { positionId: string; amount: number }) => void;

  /* comms */
  markNotifRead: (id?: string) => void;
  setNotifPref: (cat: NotificationCategory, key: "push" | "email" | "sms", v: boolean) => void;
  revokeDevice: (id: string) => void;
  openSupportCase: (p: { subject: string; category: string; txnId?: string }) => string;
  addDispute: (p: { txnId: string; category: string; description: string }) => void;

  /* demo */
  setIncidentMode: (v: boolean) => void;
  setRestrictedMode: (v: boolean) => void;
  hardReset: () => void;

  /* internal */
  pushTrace: (t: Omit<EngineTrace, "id" | "at">) => void;
  emit: (n: Omit<AppNotification, "id" | "createdAt" | "read">) => void;
  bumpLimit: (kind: Limit["kind"], usdMinorDelta: number) => void;
}

export const initialData: AppState = {
  onboarded: false,
  profile: null,
  auth: { passcodeSet: false, biometrics: false },
  accounts: [],
  transactions: [],
  quotes: [],
  recipients: [],
  cards: [],
  disputes: [],
  lpOnboarded: false,
  lpPositions: [],
  lpTransactions: [],
  notifications: [],
  notifPrefs: seedNotifPrefs(),
  devices: [],
  supportCases: [],
  limits: [],
  engineTrace: [],
  incidentMode: false,
  restrictedMode: false,
};

let toastSeq = 0;

export const useEngine = create<EngineStore>()(
  persist(
    (set, get) => ({
      ...initialData,
      hydrated: false,
      tab: "home",
      stack: [],
      sheet: null,
      toast: null,

      setHydrated: (v) => set({ hydrated: v }),
      setTab: (t) => set({ tab: t, stack: [], sheet: null }),
      go: (r) => set((s) => ({ stack: [...s.stack, r], sheet: null })),
      back: () => set((s) => ({ stack: s.stack.slice(0, -1) })),
      resetToTab: () => set({ stack: [], sheet: null }),
      openSheet: (sh) => set({ sheet: sh }),
      closeSheet: () => set({ sheet: null }),
      showToast: (t) => set({ toast: { ...t, id: `toast_${++toastSeq}` } }),
      clearToast: () => set({ toast: null }),

      pushTrace: (t) =>
        set((s) => ({
          engineTrace: [
            { ...t, id: rid("trace"), at: Date.now() },
            ...s.engineTrace,
          ].slice(0, 60),
        })),

      emit: (n) =>
        set((s) => ({
          notifications: [
            { ...n, id: rid("ntf"), createdAt: Date.now(), read: false },
            ...s.notifications,
          ].slice(0, 80),
        })),

      bumpLimit: (kind, delta) =>
        set((s) => ({
          limits: s.limits.map((l) =>
            l.kind === kind ? { ...l, used: Math.max(0, l.used + delta) } : l
          ),
        })),

      /* ---------------- onboarding ---------------- */

      createAccount: ({ firstName, lastName, email, country, flag, withDemoFunds }) => {
        const now = Date.now();
        set({
          onboarded: true,
          profile: {
            firstName,
            lastName,
            email,
            phone: "+234 ••• ••• 412",
            country,
            countryFlag: flag,
            createdAt: now,
            verification: "not_started",
            kycTier: 0,
          },
          accounts: emptyAccounts(),
          recipients: seedRecipients(),
          devices: seedDevices(),
          limits: seedLimits(),
          notifications: [
            {
              id: rid("ntf"),
              category: "account",
              title: "Welcome to Elsewhere",
              body: "Your multi-currency account is ready. Verify your identity to unlock all limits.",
              createdAt: now,
              read: false,
            },
          ],
          engineTrace: [
            { id: rid("trace"), at: now, stage: "Identity", detail: "Account created for " + firstName, kind: "ok" as const },
            { id: rid("trace"), at: now, stage: "Ledger", detail: "Currency accounts opened: USD, EUR, NGN", kind: "info" as const },
          ],
        });
        get().pushTrace({ stage: "Routing", detail: "Country capabilities applied: " + country, kind: "info" });
        if (withDemoFunds) seedDemoFunds(set, get);
      },

      setPasscode: () => {
        set((s) => ({ auth: { ...s.auth, passcodeSet: true } }));
        get().pushTrace({ stage: "Identity", detail: "Passcode set · device binding registered", kind: "ok" });
      },

      toggleBiometrics: () => {
        set((s) => ({ auth: { ...s.auth, biometrics: !s.auth.biometrics } }));
      },

      submitVerification: () => {
        const s = get();
        if (!s.profile) return;
        set({
          profile: { ...s.profile, verification: "in_progress" },
        });
        get().pushTrace({ stage: "Identity", detail: "KYC documents submitted for review", kind: "info" });
        get().emit({
          category: "account",
          title: "Verification in progress",
          body: "We're reviewing your documents. Most reviews complete within a few minutes.",
        });
      },

      /* ---------------- money ---------------- */

      createSendPlan: ({ recipientId, from, to, amount }) => {
        const rate = liveRate(from, to);
        const effectiveRate = rate * (1 - FEES.fxMarkupPct);
        const fee = transferFee(amount, from);
        const dest = convertMinor(amount, effectiveRate, cur(to).precision);
        const q: Quote = {
          id: rid("qte"),
          from,
          to,
          rate: effectiveRate,
          sourceAmount: amount,
          destAmount: dest,
          fee,
          createdAt: Date.now(),
          expiresAt: Date.now() + 60_000,
          locked: false,
        };
        set((s) => ({ quotes: [q, ...s.quotes].slice(0, 20) }));
        get().pushTrace({
          stage: "FX",
          detail: `Quote ${from}→${to} @ ${effectiveRate.toFixed(4)} · expires in 60s`,
          kind: "info",
        });
        return q;
      },

      executeSend: ({ quoteId, recipientId, note }) => {
        const s = get();
        const q = s.quotes.find((x) => x.id === quoteId);
        const r = s.recipients.find((x) => x.id === recipientId);
        if (!q || !r || !s.profile) return null;
        if (Date.now() > q.expiresAt) {
          get().showToast({ title: "Quote expired", desc: "Get a new rate to continue.", kind: "warn" });
          return null;
        }
        /* §66 idempotency: collapse duplicate submissions */
        const idem = `send:${q.id}:${recipientId}`;
        if (s.transactions.some((t) => t.idempotencyKey === idem)) {
          const existing = s.transactions.find((t) => t.idempotKey_placeholder ?? t.idempotencyKey === idem);
          return existing?.id ?? null;
        }
        const acct = s.accounts.find((a) => a.currency === q.from);
        if (!acct) return null;
        const debit = q.sourceAmount + q.fee;
        if (acct.available < debit) {
          get().showToast({
            title: "Insufficient available funds",
            desc: `You need ${formatAmount(debit, cur(q.from).precision, { symbol: cur(q.from).symbol })} available in ${q.from}.`,
            kind: "error",
          });
          return null;
        }

        const isFirst = !s.transactions.some((t) => t.type === "send");
        const outcome = sendOutcome(isFirst);
        const now = Date.now();
        const txn: Transaction = {
          id: rid("txn"),
          idempotencyKey: idem,
          type: "send",
          status: "processing",
          amount: q.destAmount,
          currency: q.to,
          fee: q.fee,
          counterparty: r.name,
          counterpartyDetail: r.detail,
          direction: "out",
          createdAt: now,
          reference: `EW-${now.toString(36).toUpperCase().slice(-6)}`,
          note,
          fx: {
            fromCurrency: q.from,
            toCurrency: q.to,
            rate: q.rate,
            sourceAmount: q.sourceAmount,
            destAmount: q.destAmount,
          },
          timeline: txTimeline("send", now),
          resolveAt: now + outcome.resolveInMs,
          plannedOutcome: outcome.kind as TxStatus,
          failureReason: outcome.failureReason,
        };
        set({
          accounts: s.accounts.map((a) =>
            a.id === acct.id ? { ...a, available: a.available - debit } : a
          ),
          transactions: [txn, ...s.transactions],
        });
        get().bumpLimit("daily_send", Math.round(q.sourceAmount * (q.from === "USD" ? 1 : q.from === "EUR" ? 1.09 : 0.000647)));
        /* machine trace (§83) */
        get().pushTrace({ stage: "Risk / policy", detail: `Send to ${r.name} passed policy checks`, txnId: txn.id, kind: "ok" });
        get().pushTrace({ stage: "Money Engine", detail: `Debit ${formatAmount(debit, cur(q.from).precision, { symbol: cur(q.from).symbol })} ${q.from}`, txnId: txn.id, kind: "info" });
        get().pushTrace({ stage: "Ledger", detail: `Double-entry posted · hold created`, txnId: txn.id, kind: "info" });
        get().pushTrace({ stage: "Routing", detail: `Partner rail selected for ${q.to} payout`, txnId: txn.id, kind: "info" });
        get().pushTrace({ stage: "Partner", detail: `Instruction sent to ${q.to} payout partner`, txnId: txn.id, kind: "info" });
        return txn.id;
      },

      simulateIncoming: ({ from, currency: ccy, amount }) => {
        const now = Date.now();
        const senders = ["Maya Chen", "Daniel Reyes", "Amara Obi"];
        const name = senders[Math.floor(Math.random() * senders.length)];
        const acct = get().accounts.find((a) => a.currency === ccy);
        if (!acct) return;
        const txn: Transaction = {
          id: rid("txn"),
          idempotencyKey: rid("idem"),
          type: "receive",
          status: "completed",
          amount,
          currency: ccy,
          fee: 0,
          counterparty: name,
          counterpartyDetail: `Elsewhere user · from ${from}`,
          direction: "in",
          createdAt: now,
          completedAt: now,
          reference: `EW-${now.toString(36).toUpperCase().slice(-6)}`,
          timeline: txTimeline("receive", now).map((t) => ({ ...t, state: "done" as const, at: now })),
        };
        set((s) => ({
          accounts: s.accounts.map((a) =>
            a.id === acct.id ? { ...a, available: a.available + amount } : a
          ),
          transactions: [txn, ...s.transactions],
        }));
        get().pushTrace({ stage: "Ledger", detail: `Credit ${formatAmount(amount, cur(ccy).precision, { symbol: cur(ccy).symbol })} ${ccy} from ${name}`, txnId: txn.id, kind: "ok" });
        get().pushTrace({ stage: "Reconciliation", detail: "Incoming credit matched to ledger", txnId: txn.id, kind: "ok" });
        get().emit({
          category: "money",
          title: "Money received",
          body: `${formatAmount(amount, cur(ccy).precision, { symbol: cur(ccy).symbol })} ${ccy} from ${name}.`,
          txnId: txn.id,
        });
      },

      createPaymentRequest: ({ name, currency: ccy, amount }) => {
        get().emit({
          category: "payments",
          title: "Payment request created",
          body: `Requested ${formatAmount(amount, cur(ccy).precision, { symbol: cur(ccy).symbol })} ${ccy} from ${name}. The request expires in 7 days.`,
        });
        get().pushTrace({ stage: "Money Engine", detail: `Payment request issued to ${name}`, kind: "info" });
        const n = get().notifications[0];
        return n;
      },

      createQuote: ({ from, to, amount }) => {
        const rate = liveRate(from, to) * (1 - FEES.fxMarkupPct);
        const dest = convertMinor(amount, rate, cur(to).precision);
        const fee = Math.max(Math.round(amount * FEES.transferPct), FEES.transferMin[from] ?? 50);
        const q: Quote = {
          id: rid("qte"),
          from,
          to,
          rate,
          sourceAmount: amount,
          destAmount: dest,
          fee,
          createdAt: Date.now(),
          expiresAt: Date.now() + 60_000,
          locked: false,
        };
        set((s) => ({ quotes: [q, ...s.quotes].slice(0, 20) }));
        get().pushTrace({ stage: "FX", detail: `Quote ${from}→${to} @ ${rate.toFixed(4)} · expires in 60s`, kind: "info" });
        return q;
      },

      executeConvert: (quoteId) => {
        const s = get();
        const q = s.quotes.find((x) => x.id === quoteId);
        if (!s.profile || !q) return;
        if (Date.now() > q.expiresAt) {
          get().showToast({ title: "Quote expired", desc: "Never executed against an expired rate. Get a new quote.", kind: "warn" });
          return;
        }
        const idem = `convert:${q.id}`;
        if (s.transactions.some((t) => t.idempotencyKey === idem)) return;
        const src = s.accounts.find((a) => a.currency === q.from);
        const dst = s.accounts.find((a) => a.currency === q.to);
        if (!src || !dst) return;
        const debit = q.sourceAmount + q.fee;
        if (src.available < debit) {
          get().showToast({ title: "Insufficient available funds", kind: "error" });
          return;
        }
        const now = Date.now();
        const txn: Transaction = {
          id: rid("txn"),
          idempotencyKey: idem,
          type: "convert",
          status: "processing",
          amount: q.destAmount,
          currency: q.to,
          fee: q.fee,
          counterparty: `${q.from} → ${q.to}`,
          direction: "in",
          createdAt: now,
          reference: `FX-${now.toString(36).toUpperCase().slice(-6)}`,
          fx: { fromCurrency: q.from, toCurrency: q.to, rate: q.rate, sourceAmount: q.sourceAmount, destAmount: q.destAmount },
          timeline: txTimeline("convert", now),
          resolveAt: now + 1800,
          plannedOutcome: "completed",
        };
        set({
          accounts: s.accounts.map((a) =>
            a.id === src.id ? { ...a, available: a.available - debit } : a
          ),
          transactions: [txn, ...s.transactions],
        });
        get().bumpLimit("conversion", Math.round(q.sourceAmount * (q.from === "USD" ? 1 : q.from === "EUR" ? 1.09 : 0.000647)));
        get().pushTrace({ stage: "Money Engine", detail: `Convert ${formatAmount(q.sourceAmount, cur(q.from).precision, { symbol: cur(q.from).symbol })} ${q.from} → ${formatAmount(q.destAmount, cur(q.to).precision, { symbol: cur(q.to).symbol })} ${q.to}`, txnId: txn.id, kind: "info" });
        get().pushTrace({ stage: "Ledger", detail: "Paired ledger entries posted", txnId: txn.id, kind: "info" });
        get().pushTrace({ stage: "Liquidity", detail: `Sourced from corridor liquidity (${q.from}→${q.to})`, txnId: txn.id, kind: "ok" });
      },

      deposit: ({ currency: ccy, amount, method }) => {
        const s = get();
        if (!s.profile) return "";
        const acct = s.accounts.find((a) => a.currency === ccy && a.status === "active");
        if (!acct) return "";
        const fee = method === "card" ? Math.round(amount * FEES.depositCardPct) : 0;
        const outcome = depositOutcome(method);
        const now = Date.now();
        const idem = `deposit:${now}`;
        const txn: Transaction = {
          id: rid("txn"),
          idempotencyKey: idem,
          type: "deposit",
          status: outcome.kind === "pending" ? "pending" : "processing",
          amount: amount - fee,
          currency: ccy,
          fee,
          counterparty: method === "card" ? "Debit card funding" : method === "bank" ? "Bank transfer" : "Local payment method",
          direction: "in",
          createdAt: now,
          reference: `DP-${now.toString(36).toUpperCase().slice(-6)}`,
          timeline: txTimeline("deposit", now),
          resolveAt: now + outcome.resolveInMs,
          plannedOutcome: outcome.kind as TxStatus,
        };
        set({
          transactions: [txn, ...s.transactions],
          accounts: s.accounts.map((a) =>
            a.id === acct.id && outcome.kind !== "failed"
              ? { ...a, pending: a.pending + (amount - fee) }
              : a
          ),
        });
        get().pushTrace({ stage: "Money Engine", detail: `Funding instruction via ${method}`, txnId: txn.id, kind: "info" });
        get().pushTrace({ stage: "Partner", detail: `Waiting on ${method} settlement`, txnId: txn.id, kind: "info" });
        return txn.id;
      },

      withdraw: ({ currency: ccy, amount }) => {
        const s = get();
        if (!s.profile) return "";
        const acct = s.accounts.find((a) => a.currency === ccy);
        if (!acct) return "";
        const fee = FEES.withdrawFlat[ccy] ?? 150;
        const total = amount + fee;
        if (acct.available < total) {
          get().showToast({ title: "Insufficient available funds", kind: "error" });
          return "";
        }
        const outcome = withdrawOutcome();
        const now = Date.now();
        const idem = `withdraw:${now}`;
        const txn: Transaction = {
          id: rid("txn"),
          idempotencyKey: idem,
          type: "withdraw",
          status: "processing",
          amount,
          currency: ccy,
          fee,
          counterparty: "Linked bank account •••• 7041",
          direction: "out",
          createdAt: now,
          reference: `WD-${now.toString(36).toUpperCase().slice(-6)}`,
          timeline: txTimeline("withdraw", now),
          resolveAt: now + outcome.resolveInMs,
          plannedOutcome: outcome.kind as TxStatus,
          failureReason: outcome.kind === "failed" ? "Payout partner rejected the instruction. Your available balance has been restored." : undefined,
        };
        set({
          accounts: s.accounts.map((a) =>
            a.id === acct.id ? { ...a, available: a.available - total } : a
          ),
          transactions: [txn, ...s.transactions],
        });
        get().pushTrace({ stage: "Money Engine", detail: `Payout ${formatAmount(amount, cur(ccy).precision, { symbol: cur(ccy).symbol })} ${ccy} initiated`, txnId: txn.id, kind: "info" });
        get().pushTrace({ stage: "Routing", detail: "Payout engine selected rail", txnId: txn.id, kind: "info" });
        return txn.id;
      },

      /* ---------------- recipients ---------------- */

      addRecipient: (p) => {
        const r: Recipient = {
          ...p,
          id: rid("rcp"),
          createdAt: Date.now(),
          avatarHue: Math.floor(Math.random() * 360),
          verified: false,
        };
        set((s) => ({ recipients: [r, ...s.recipients] }));
        get().pushTrace({ stage: "Identity", detail: `Recipient validation queued: ${r.name}`, kind: "info" });
        return r.id;
      },

      /* ---------------- cards ---------------- */

      createVirtualCard: () => {
        const s = get();
        if (!s.profile) return;
        const now = Date.now();
        const card: Card = {
          id: rid("card"),
          label: "Virtual card",
          kind: "virtual",
          last4: String(1000 + Math.floor(Math.random() * 9000)),
          expiry: "09/29",
          cvv: String(100 + Math.floor(Math.random() * 900)),
          status: "active",
          currency: "USD",
          frozen: false,
          createdAt: now,
          controls: { online: true, atm: false, contactless: true, international: true, monthlyLimit: 200_000_00 },
          walletAdded: false,
        };
        set({ cards: [card, ...s.cards] });
        get().pushTrace({ stage: "Money Engine", detail: `Virtual card •••• ${card.last4} issued`, kind: "ok" });
        get().emit({
          category: "cards",
          title: "Virtual card created",
          body: `Your new virtual card •••• ${card.last4} is ready to spend.`,
        });
      },

      orderPhysicalCard: ({ label }) => {
        const now = Date.now();
        const card: Card = {
          id: rid("card"),
          label,
          kind: "physical",
          last4: String(1000 + Math.floor(Math.random() * 9000)),
          expiry: "09/29",
          cvv: String(100 + Math.floor(Math.random() * 900)),
          status: "ordered",
          currency: "USD",
          frozen: false,
          createdAt: now,
          shipping: {
            courier: "GlobalPost Express",
            eta: now + 5 * DAY,
            steps: [
              { label: "Ordered", state: "done", at: now },
              { label: "Prepared", state: "queued" },
              { label: "Shipped", state: "queued" },
              { label: "Out for delivery", state: "queued" },
              { label: "Delivered", state: "queued" },
              { label: "Activated", state: "queued" },
            ],
          },
          controls: { online: true, atm: true, contactless: true, international: true, monthlyLimit: 500_000_00 },
          walletAdded: false,
        };
        set({ cards: [card, ...s.cards] });
        get().emit({
          category: "cards",
          title: "Physical card ordered",
          body: `Your ${label} is being prepared. Delivery in about 5 business days.`,
        });
      },

      activateCard: (id) => {
        set((s) => ({
          cards: s.cards.map((c) =>
            c.id === id
              ? {
                  ...c,
                  status: "active",
                  shipping: c.shipping
                    ? { ...c.shipping, steps: c.shipping.steps.map((st) => st.label === "Activated" ? { ...st, state: "done" as const, at: Date.now() } : st) }
                    : undefined,
                }
              : c
          ),
        }));
        get().showToast({ title: "Card activated", desc: "You can spend with it right away.", kind: "ok" });
      },

      toggleFreeze: (id) => {
        const s = get();
        const card = s.cards.find((c) => c.id === id);
        if (!card) return;
        const nowFrozen = !card.frozen;
        set({ cards: s.cards.map((c) => (c.id === id ? { ...c, frozen: nowFrozen, status: nowFrozen ? "frozen" : "active" } : c)) });
        get().emit({
          category: "security",
          title: nowFrozen ? "Card frozen" : "Card unfrozen",
          body: nowFrozen
            ? `Card •••• ${card.last4} frozen. New authorizations will be blocked.`
            : `Card •••• ${card.last4} is active again.`,
          sensitive: true,
        });
      },

      setCardControl: (id, key, value) => {
        set((s) => ({
          cards: s.cards.map((c) => (c.id === id ? { ...c, controls: { ...c.controls, [key]: value } } : c)),
        }));
      },

      addToWallet: (id) => {
        set((s) => ({ cards: s.cards.map((c) => (c.id === id ? { ...c, walletAdded: true } : c)) }));
        get().showToast({ title: "Added to Apple Pay", desc: "Tokenized representation — your balance stays in Elsewhere.", kind: "ok" });
      },

      simulateCardPurchase: (id) => {
        const s = get();
        const card = s.cards.find((c) => c.id === id);
        if (!card || card.frozen || card.status !== "active") {
          get().showToast({ title: "Card can't authorize", desc: "Frozen or not yet active cards can't spend.", kind: "warn" });
          return;
        }
        const m = DEMO_MERCHANTS[Math.floor(Math.random() * DEMO_MERCHANTS.length)];
        const now = Date.now();
        const baseAmount = 2000 + Math.floor(Math.random() * 40000);
        const merchantCcy = m.currency;
        const acct = s.accounts.find((a) => a.currency === merchantCcy) ?? s.accounts.find((a) => a.currency === "USD");
        if (!acct) return;
        let fundingCurrency = acct.currency;
        let amount = baseAmount;
        let fx: Transaction["fx"] | undefined;
        if (merchantCcy !== acct.currency) {
          const rate = liveRate(acct.currency, merchantCcy) * (1 - FEES.cardFxPct);
          amount = convertMinor(baseAmount, rate, cur(merchantCcy).precision);
          fundingCurrency = acct.currency;
          fx = { fromCurrency: acct.currency, toCurrency: merchantCcy, rate, sourceAmount: baseAmount, destAmount: amount };
        }
        if (acct.available < baseAmount) {
          get().showToast({ title: "Insufficient available funds", desc: "Card authorization declined.", kind: "error" });
          return;
        }
        const outcome = cardPurchaseOutcome();
        const txn: Transaction = {
          id: rid("txn"),
          idempotencyKey: rid("idem"),
          type: "card",
          status: outcome.kind === "pending" ? "pending" : "processing",
          amount,
          currency: merchantCcy,
          fee: 0,
          counterparty: m.name,
          counterpartyDetail: m.category,
          direction: "out",
          createdAt: now,
          reference: `CD-${now.toString(36).toUpperCase().slice(-6)}`,
          cardId: card.id,
          category: m.category,
          fundingCurrency,
          fx,
          timeline: txTimeline("card", now),
          resolveAt: now + outcome.resolveInMs,
          plannedOutcome: outcome.kind as TxStatus,
        };
        set({
          accounts: s.accounts.map((a) => (a.id === acct.id ? { ...a, available: a.available - baseAmount } : a)),
          transactions: [txn, ...s.transactions],
        });
        get().bumpLimit("card", Math.round(baseAmount * (fundingCurrency === "USD" ? 1 : fundingCurrency === "EUR" ? 1.09 : 0.000647)));
        get().pushTrace({ stage: "Risk", detail: `Card auth •••• ${card.last4} at ${m.name}`, txnId: txn.id, kind: "info" });
        get().pushTrace({ stage: "Ledger", detail: `Hold placed on ${fundingCurrency} balance`, txnId: txn.id, kind: "info" });
        if (fx) get().pushTrace({ stage: "FX", detail: `Cross-border spend ${fundingCurrency}→${merchantCcy} @ ${fx.rate.toFixed(4)}`, txnId: txn.id, kind: "info" });
      },

      simulateHotelHold: (id) => {
        const s = get();
        const card = s.cards.find((c) => c.id === id);
        if (!card) return;
        const acct = s.accounts.find((a) => a.currency === "USD");
        if (!acct || acct.available < 300_00) {
          get().showToast({ title: "Insufficient available funds", kind: "error" });
          return;
        }
        const now = Date.now();
        const txn: Transaction = {
          id: rid("txn"),
          idempotencyKey: rid("idem"),
          type: "card",
          status: "held",
          amount: 300_00,
          currency: "USD",
          fee: 0,
          counterparty: "Aurora Hotels",
          counterpartyDetail: "Authorization hold · 5 nights",
          direction: "out",
          createdAt: now,
          reference: `HD-${now.toString(36).toUpperCase().slice(-6)}`,
          cardId: card.id,
          category: "Travel",
          timeline: [
            { label: "Authorized", state: "done", at: now },
            { label: "$300.00 held", state: "done", at: now },
            { label: "Final capture", state: "active" },
            { label: "Remaining released", state: "queued" },
          ],
          resolveAt: now + 7000,
          plannedOutcome: "completed",
          note: "hold_scenario",
        };
        set({
          accounts: s.accounts.map((a) =>
            a.id === acct.id ? { ...a, available: a.available - 300_00, held: a.held + 300_00 } : a
          ),
          transactions: [txn, ...s.transactions],
        });
        get().pushTrace({ stage: "Ledger", detail: "Authorization hold: $300.00 → Held", txnId: txn.id, kind: "hold" });
      },

      refundCardTxn: (txnId) => {
        const s = get();
        const orig = s.transactions.find((t) => t.id === txnId);
        if (!orig || orig.status !== "completed") return;
        const acct = s.accounts.find((a) => a.currency === orig.currency) ?? s.accounts.find((a) => a.currency === orig.fundingCurrency);
        if (!acct) return;
        const now = Date.now();
        const refund: Transaction = {
          id: rid("txn"),
          idempotencyKey: rid("idem"),
          type: "refund",
          status: "completed",
          amount: orig.amount,
          currency: orig.currency,
          fee: 0,
          counterparty: orig.counterparty,
          counterpartyDetail: "Refund to card",
          direction: "in",
          createdAt: now,
          completedAt: now,
          reference: `RF-${now.toString(36).toUpperCase().slice(-6)}`,
          cardId: orig.cardId,
          linkedTxnId: orig.id,
          timeline: [
            { label: "Refund initiated by merchant", state: "done", at: now },
            { label: "Credited to your balance", state: "done", at: now },
          ],
        };
        /* §29: original stays immutable; refund is a new linked event */
        set({
          accounts: s.accounts.map((a) => (a.id === acct.id ? { ...a, available: a.available + orig.amount } : a)),
          transactions: [refund, ...s.transactions],
        });
        get().emit({
          category: "money",
          title: "Refund received",
          body: `${formatAmount(orig.amount, cur(orig.currency).precision, { symbol: cur(orig.currency).symbol })} ${orig.currency} refunded by ${orig.counterparty}.`,
          txnId: refund.id,
        });
      },

      replaceCard: (id, reason) => {
        set((s) => ({
          cards: s.cards.map((c) =>
            c.id === id ? { ...c, status: "terminated", frozen: true, label: `${c.label} · replaced (${reason})` } : c
          ),
        }));
        get().orderPhysicalCard({ label: "Replacement card" });
        get().emit({
          category: "security",
          title: "Card terminated",
          body: `Card terminated (${reason.toLowerCase()}). A replacement has been ordered and is on its way.`,
          sensitive: true,
        });
      },

      /* ---------------- merchant ---------------- */

      payQR: ({ merchantIndex, amount, fundingCurrency }) => {
        const s = get();
        const m = ["Osborn Pharmacy", "Ridgeway Books", "Casa Verde Restaurant"][merchantIndex];
        const merchantCcy = ["NGN", "USD", "EUR"][merchantIndex];
        const acct = s.accounts.find((a) => a.currency === fundingCurrency);
        if (!acct || !s.profile) return;
        const now = Date.now();
        let fx: Transaction["fx"] | undefined;
        if (fundingCurrency !== merchantCcy) {
          const rate = liveRate(fundingCurrency, merchantCcy) * (1 - FEES.cardFxPct);
          fx = { fromCurrency: fundingCurrency, toCurrency: merchantCcy, rate, sourceAmount: Math.round(amount / rate), destAmount: amount };
        }
        if (acct.available < amount) {
          get().showToast({ title: "Insufficient available funds", kind: "error" });
          return;
        }
        const txn: Transaction = {
          id: rid("txn"),
          idempotencyKey: rid("idem"),
          type: "merchant",
          status: "processing",
          amount,
          currency: merchantCcy,
          fee: 0,
          counterparty: m,
          counterpartyDetail: "QR payment",
          direction: "out",
          createdAt: now,
          reference: `QR-${now.toString(36).toUpperCase().slice(-6)}`,
          fundingCurrency,
          fx,
          timeline: txTimeline("merchant", now),
          resolveAt: now + 2400,
          plannedOutcome: "completed",
        };
        set({
          accounts: s.accounts.map((a) => (a.id === acct.id ? { ...a, available: a.available - amount } : a)),
          transactions: [txn, ...s.transactions],
        });
        get().pushTrace({ stage: "Routing", detail: `QR payment to ${m}`, txnId: txn.id, kind: "info" });
        get().pushTrace({ stage: "Money Engine", detail: `Debit ${fundingCurrency} balance`, txnId: txn.id, kind: "info" });
      },

      payLink: ({ linkIndex, fundingCurrency }) => {
        const s = get();
        const links = [
          { name: "ABC Store", currency: "NGN", amount: 5_000_000_00 / 100 },
          { name: "Kite Tutoring", currency: "USD", amount: 8_000_00 / 100 },
          { name: "Vela Design Studio", currency: "EUR", amount: 12_000_00 / 100 },
        ];
        const l = links[Math.min(linkIndex, links.length - 1)];
        const amount = Math.round(l.amount);
        const acct = s.accounts.find((a) => a.currency === fundingCurrency);
        if (!acct || !s.profile) return;
        const now = Date.now();
        if (acct.available < amount) {
          get().showToast({ title: "Insufficient available funds", kind: "error" });
          return;
        }
        let fx: Transaction["fx"] | undefined;
        if (fundingCurrency !== l.currency) {
          const rate = liveRate(fundingCurrency, l.currency) * (1 - FEES.cardFxPct);
          fx = { fromCurrency: fundingCurrency, toCurrency: l.currency, rate, sourceAmount: Math.round(amount / rate), destAmount: amount };
        }
        const txn: Transaction = {
          id: rid("txn"),
          idempotencyKey: rid("idem"),
          type: "merchant",
          status: "processing",
          amount,
          currency: l.currency,
          fee: 0,
          counterparty: l.name,
          counterpartyDetail: "Payment link",
          direction: "out",
          createdAt: now,
          reference: `PL-${now.toString(36).toUpperCase().slice(-6)}`,
          fundingCurrency,
          fx,
          timeline: txTimeline("merchant", now),
          resolveAt: now + 2400,
          plannedOutcome: "completed",
        };
        set({
          accounts: s.accounts.map((a) => (a.id === acct.id ? { ...a, available: a.available - amount } : a)),
          transactions: [txn, ...s.transactions],
        });
        get().pushTrace({ stage: "Routing", detail: `Payment link charge to ${l.name}`, txnId: txn.id, kind: "info" });
      },

      /* ---------------- LP ---------------- */

      lpCompleteOnboarding: () => {
        set({ lpOnboarded: true });
        get().emit({
          category: "lp",
          title: "Liquidity Provider access enabled",
          body: "You can now choose a pool and provide liquidity. LP capital is separate from your account balances.",
        });
      },

      lpDeposit: ({ poolId, amount }) => {
        const s = get();
        const pool = LP_POOLS.find((p) => p.id === poolId);
        const acct = s.accounts.find((a) => a.currency === pool?.currency);
        if (!pool || !acct || !s.profile) return;
        if (acct.available < amount) {
          get().showToast({ title: "Insufficient available funds", desc: "LP capital funds from your available balance.", kind: "error" });
          return;
        }
        const now = Date.now();
        const pos = s.lpPositions.find((p) => p.poolId === poolId);
        const newPosition = pos
          ? { ...pos, principal: pos.principal + amount }
          : {
              id: rid("pos"),
              poolId,
              currency: pool.currency,
              principal: amount,
              earned: 0,
              unrealized: 0,
              status: "active" as const,
              createdAt: now,
              lastAccrualAt: now,
            };
        set({
          accounts: s.accounts.map((a) => (a.id === acct.id ? { ...a, available: a.available - amount } : a)),
          lpPositions: pos
            ? s.lpPositions.map((p) => (p.id === pos.id ? newPosition : p))
            : [newPosition, ...s.lpPositions],
          lpTransactions: [
            { id: rid("lpt"), positionId: newPosition.id, type: "deposit", amount, status: "completed", createdAt: now },
            ...s.lpTransactions,
          ],
        });
        get().pushTrace({ stage: "Liquidity", detail: `LP deposit ${formatAmount(amount, cur(pool.currency).precision, { symbol: cur(pool.currency).symbol })} ${pool.currency} → ${pool.name}`, kind: "ok" });
        get().pushTrace({ stage: "Ledger", detail: "LP position opened (separate from customer balances)", kind: "info" });
        get().emit({
          category: "lp",
          title: "Liquidity provided",
          body: `${formatAmount(amount, cur(pool.currency).precision, { symbol: cur(pool.currency).symbol })} ${pool.currency} committed to ${pool.name}.`,
        });
      },

      lpRequestWithdrawal: ({ positionId, amount }) => {
        const s = get();
        const pos = s.lpPositions.find((p) => p.id === positionId);
        if (!pos || !s.profile) return;
        const pool = LP_POOLS.find((p) => p.id === pos.poolId);
        if (!pool) return;
        const now = Date.now();
        const freeLiquidity = Math.round(pool.tvl * (1 - pool.utilization));
        const immediate = amount <= freeLiquidity;
        const lpt = {
          id: rid("lpt"),
          positionId,
          type: "withdraw_request" as const,
          amount,
          status: immediate ? ("pending" as const) : ("queued" as const),
          createdAt: now,
          note: immediate ? undefined : "Queued — pool utilization is high. You'll see it here the moment liquidity frees up.",
          eta: immediate ? now + 6000 : now + 45000,
        };
        set({
          lpTransactions: [lpt, ...s.lpTransactions],
          lpPositions: s.lpPositions.map((p) =>
            p.id === positionId ? { ...p, principal: p.principal - amount, lastAccrualAt: now } : p
          ),
        });
        get().pushTrace({ stage: "Liquidity", detail: immediate ? "Withdrawal approved — free liquidity available" : "Withdrawal queued behind pool utilization", kind: immediate ? "ok" : "warn" });
        get().emit({
          category: "lp",
          title: immediate ? "Withdrawal executing" : "Withdrawal requested",
          body: immediate
            ? "Free pool liquidity detected — settling now."
            : "Pool utilization is high. Your request will execute when liquidity frees up.",
        });
      },

      /* ---------------- comms ---------------- */

      markNotifRead: (id) =>
        set((s) => ({
          notifications: s.notifications.map((n) =>
            !id || n.id === id ? { ...n, read: true } : n
          ),
        })),

      setNotifPref: (cat, key, v) =>
        set((s) => ({
          notifPrefs: { ...s.notifPrefs, [cat]: { ...s.notifPrefs[cat], [key]: v } },
        })),

      revokeDevice: (id) => {
        set((s) => ({ devices: s.devices.filter((d) => d.id !== id) }));
        get().emit({
          category: "security",
          title: "Session revoked",
          body: "A signed-out device can no longer access your account.",
          sensitive: true,
        });
      },

      openSupportCase: ({ subject, category, txnId }) => {
        const id = rid("case");
        const now = Date.now();
        const c: SupportCase = {
          id,
          subject,
          category,
          status: "open",
          createdAt: now,
          txnId,
          updates: [
            { at: now, text: txnId ? "Case created with the transaction attached automatically." : "Case created.", by: "Elsewhere" },
          ],
        };
        set((s) => ({ supportCases: [c, ...s.supportCases] }));
        get().pushTrace({ stage: "Support", detail: `Case ${id.slice(-6).toUpperCase()} opened`, kind: "info" });
        return id;
      },

      addDispute: ({ txnId, category, description }) => {
        const s = get();
        const now = Date.now();
        set({
          disputes: [
            { id: rid("dsp"), txnId, category, description, status: "open", createdAt: now, updates: [{ at: now, text: "Dispute received. Card network investigation started." }] },
            ...s.disputes,
          ],
        });
        const c = s.supportCases;
        set({
          supportCases: [
            {
              id: rid("case"),
              subject: `Dispute · ${category}`,
              category: "dispute",
              status: "investigating",
              createdAt: now,
              txnId,
              updates: [
                { at: now, text: "Dispute case created with the transaction attached.", by: "Elsewhere" },
                { at: now, text: "Card network investigation started.", by: "Elsewhere" },
              ],
            },
            ...c,
          ],
        });
      },

      /* ---------------- demo ---------------- */

      setIncidentMode: (v) => {
        set({ incidentMode: v });
        if (v) {
          get().emit({
            category: "system",
            title: "Some transfers may be delayed",
            body: "A partner rail is slower than usual. Your money is safe — statuses update automatically.",
          });
        }
      },

      setRestrictedMode: (v) => set({ restrictedMode: v }),

      hardReset: () => {
        set({ ...initialData, engineTrace: [] });
      },

      /* ---------------- tick: the reconciliation sweep ---------------- */

      tick: (now) => {
        const s = get();
        let changed = false;
        const patch: Partial<AppState> = {};

        /* 1) resolve in-flight transactions whose deadline has passed */
        if (s.transactions.some((t) => t.resolveAt && now >= t.resolveAt && (t.status === "processing" || t.status === "pending" || t.status === "unknown") && !t.resolved)) {
          const txns = s.transactions.map((t) => {
            if (!t.resolveAt || now < t.resolveAt || (t.status !== "processing" && t.status !== "pending" && t.status !== "unknown") || t.resolved) return t;
            const outcome = t.plannedOutcome ?? "completed";
            const resolved: Transaction = { ...t, resolved: true };
            const doneSteps = (steps: TimelineStep[], at: number): TimelineStep[] =>
              steps.map((st) => ({ ...st, state: "done" as const, at: st.state === "queued" || st.state === "active" ? at : st.at }));

            if (t.type === "card" && t.note === "hold_scenario") {
              /* capture final $260, release $40 (§28) */
              resolved.status = "completed";
              resolved.completedAt = now;
              resolved.amount = 260_00;
              resolved.timeline = [
                { label: "Authorized", state: "done", at: t.createdAt },
                { label: "$300.00 held", state: "done", at: t.createdAt },
                { label: "Final capture $260.00", state: "done", at: now },
                { label: "$40.00 released to Available", state: "done", at: now },
              ];
              resolved.note = "Final amount $260.00 · $40.00 hold released";
              patch.accounts = (patch.accounts ?? s.accounts).map((a) =>
                a.currency === "USD" ? { ...a, held: Math.max(0, a.held - 300_00), available: a.available + 40_00 } : a
              );
              changed = true;
              return resolved;
            }

            if (outcome === "completed") {
              resolved.status = "completed";
              resolved.completedAt = now;
              resolved.timeline = doneSteps(t.timeline, now);
              patch.accounts = patch.accounts ?? s.accounts;
              /* credit flows */
              if (t.type === "deposit") {
                patch.accounts = patch.accounts.map((a) => {
                  if (a.currency !== t.currency) return a;
                  if (a.id === "acct_GBP") return a;
                  return { ...a, pending: Math.max(0, a.pending - (t.amount + t.fee)), available: a.available + t.amount };
                });
              }
              if (t.type === "convert" && t.fx) {
                patch.accounts = patch.accounts.map((a) => {
                  if (a.currency === t.fx!.toCurrency) return { ...a, available: a.available + t.amount };
                  return a;
                });
              }
              changed = true;
            } else if (outcome === "pending") {
              resolved.status = "pending";
              resolved.timeline = t.timeline.map((st) =>
                st.state === "active" ? { ...st, state: "done" as const, at: now } : st.state === "queued" && st.label === "Settled" ? st : { ...st }
              );
              /* extend deadline: pending resolves later */
              resolved.resolveAt = now + 9000 + Math.random() * 6000;
              resolved.plannedOutcome = "completed";
              resolved.resolved = false;
              changed = true;
            } else if (outcome === "unknown") {
              resolved.status = "unknown";
              resolved.timeline = [
                ...t.timeline,
                { label: "Awaiting partner confirmation", state: "active", note: "We are confirming the result. Do not retry unless instructed." },
              ];
              resolved.resolveAt = now + 12000;
              resolved.plannedOutcome = "completed";
              resolved.resolved = false;
              changed = true;
            } else {
              /* genuine failure → restore funds (§64) */
              resolved.status = "failed";
              resolved.completedAt = now;
              resolved.timeline = t.timeline.map((st) =>
                st.state === "active" ? { ...st, state: "failed" as const, note: t.failureReason } : st
              );
              const debitBack = t.type === "deposit" ? 0 : t.type === "convert" ? t.fx!.sourceAmount + t.fee : t.type === "withdraw" ? t.amount + t.fee : t.fx && t.direction === "out" ? t.fx.sourceAmount : t.amount;
              if (debitBack > 0) {
                const ccy = t.type === "convert" ? t.fx!.fromCurrency : t.fx && t.direction === "out" && t.type !== "card" ? t.fx.fromCurrency : t.currency;
                patch.accounts = patch.accounts.map((a) =>
                  a.currency === ccy ? { ...a, available: a.available + debitBack } : a
                );
              }
              changed = true;
            }
            return resolved;
          });
          if (changed) patch.transactions = txns;
        }

        /* 2) physical card shipment progression */
        const shippingCards = s.cards.filter((c) => c.kind === "physical" && c.status !== "active" && c.status !== "terminated" && c.status !== "frozen");
        if (shippingCards.length) {
          let cardsChanged = false;
          const cards = s.cards.map((c) => {
            if (c.kind !== "physical" || c.status === "active" || c.status === "terminated" || c.status === "frozen") return c;
            const elapsed = now - c.createdAt;
            const stage = elapsed > 32_000 ? "delivered" : elapsed > 24_000 ? "out_for_delivery" : elapsed > 16_000 ? "shipped" : elapsed > 8_000 ? "prepared" : "ordered";
            if (stage !== c.status) {
              cardsChanged = true;
              return { ...c, status: stage as Card["status"] };
            }
            return c;
          });
          if (cardsChanged) {
            patch.cards = cards.map((c) =>
              c.shipping
                ? {
                    ...c,
                    shipping: {
                      ...c.shipping,
                      steps: c.shipping.steps.map((st) => {
                        const idx = ["Ordered", "Prepared", "Shipped", "Out for delivery", "Delivered"].findIndex((l) => l === st.label);
                        const thresholds = [0, 8000, 16000, 24000, 32000];
                        return now - c.createdAt >= thresholds[idx] ? { ...st, state: "done" as const, at: c.createdAt + thresholds[idx] } : st;
                      }),
                    },
                  }
                : c
            );
          }
        }

        /* 3) LP earnings accrual (§53–54): indicative, never "guaranteed" */
        if (s.lpPositions.length) {
          const SCALE = 2400; // prototype time compression
          let lpChanged = false;
          const positions = s.lpPositions.map((p) => {
            const pool = LP_POOLS.find((pp) => pp.id === p.poolId);
            if (!pool) return p;
            const dt = Math.min(now - p.lastAccrualAt, 60_000);
            if (dt < 1000) return p;
            const accrual = Math.round(p.principal * pool.indicativeYield * (dt / 31_536_000_000) * SCALE);
            if (accrual <= 0) return p;
            lpChanged = true;
            return { ...p, unrealized: p.unrealized + accrual, lastAccrualAt: now };
          });
          if (lpChanged) patch.lpPositions = positions;
        }

        /* 4) queued LP withdrawals settle when eta passes */
        const queued = s.lpTransactions.filter((t) => t.status === "pending" || t.status === "queued");
        if (queued.length) {
          let lptChanged = false;
          const lpts = s.lpTransactions.map((t) => {
            if ((t.status !== "pending" && t.status !== "queued") || !t.eta || now < t.eta) return t;
            lptChanged = true;
            return { ...t, status: "completed" as const, type: "withdraw_executed" as const };
          });
          if (lptChanged) {
            patch.lpTransactions = lpts;
            const poolCcy: Record<string, string> = {};
            for (const p of s.lpPositions) poolCcy[p.id] = p.currency;
            for (const t of queued) {
              if (!t.eta || now < t.eta) continue;
              const ccy = poolCcy[t.positionId];
              patch.accounts = (patch.accounts ?? s.accounts).map((a) =>
                a.currency === ccy ? { ...a, available: a.available + t.amount } : a
              );
              get().emit({
                category: "lp",
                title: "Liquidity withdrawal completed",
                body: `${formatAmount(t.amount, cur(ccy).precision, { symbol: cur(ccy).symbol })} ${ccy} returned to your available balance.`,
              });
            }
          }
        }

        /* 5) verification review completes */
        if (s.profile?.verification === "in_progress") {
          /* find submission: use notifications as marker */
          const submittedAt = s.notifications.find((n) => n.title === "Verification in progress")?.createdAt;
          if (submittedAt && now - submittedAt > 8000) {
            patch.profile = { ...s.profile, verification: "verified", kycTier: 2 };
            get().emit({
              category: "account",
              title: "You're verified",
              body: "Identity checks passed. All product limits unlocked.",
            });
            get().pushTrace({ stage: "Identity", detail: "KYC cleared · tier 2 unlocked", kind: "ok" });
          }
        }

        /* 6) support cases progress */
        const openCases = s.supportCases.filter((c) => c.status !== "resolved");
        if (openCases.length) {
          let caseChanged = false;
          const cases = s.supportCases.map((c) => {
            if (c.status === "resolved") return c;
            const age = now - c.createdAt;
            if (c.status === "open" && age > 12_000) {
              caseChanged = true;
              return {
                ...c,
                status: "investigating" as const,
                updates: [...c.updates, { at: now, text: "Partner confirmation requested.", by: "Elsewhere" }],
              };
            }
            if (c.status === "investigating" && age > 30_000) {
              caseChanged = true;
              return {
                ...c,
                status: "resolved" as const,
                updates: [...c.updates, { at: now, text: "Resolved. The counterparty confirmed the original instruction.", by: "Elsewhere" }],
              };
            }
            return c;
          });
          if (caseChanged) patch.supportCases = cases;
        }

        /* 7) gentle pool utilization drift */
        /* (kept static in prototype to keep numbers stable across screens) */

        if (changed || Object.keys(patch).length) set(patch as AppState);
      },
    }),
    {
      name: "elsewhere-engine-v1",
      storage: createJSONStorage(() => localStorage),
      partialize: (state) => {
        const { hydrated, tab, stack, sheet, toast, ...data } = state;
        void hydrated; void tab; void stack; void sheet; void toast;
        return data as AppState;
      },
      onRehydrateStorage: () => (state) => {
        state?.setHydrated(true);
      },
    }
  )
);

/* ------------------------------------------------------------------ */
/* demo fund seeding (prototype-only, clearly labelled in UI)          */
/* ------------------------------------------------------------------ */

function seedDemoFunds(
  set: (partial: Partial<AppState> | ((s: AppState) => Partial<AppState>)) => void,
  get: () => EngineStore
) {
  const now = Date.now();
  const hist: Transaction[] = [];
  const mk = (
    partial: Partial<Transaction> & { amount: number; currency: string; counterparty: string; type: TxType; direction: "in" | "out"; daysAgo: number }
  ): Transaction => {
    const at = now - partial.daysAgo * DAY - Math.floor(Math.random() * 6 * HOUR);
    return {
      id: rid("txn"),
      idempotencyKey: rid("idem"),
      status: "completed",
      fee: 0,
      reference: `EW-${at.toString(36).toUpperCase().slice(-6)}`,
      createdAt: at,
      completedAt: at,
      timeline: [],
      ...partial,
    } as Transaction;
  };

  hist.push(
    mk({ type: "deposit", amount: 820_000_00, currency: "USD", counterparty: "Bank transfer · Chase •••• 2210", direction: "in", daysAgo: 12 }),
    mk({ type: "deposit", amount: 342_000_000_00, currency: "NGN", counterparty: "Bank transfer · GTBank •••• 8843", direction: "in", daysAgo: 10 }),
    mk({ type: "deposit", amount: 120_000_00, currency: "EUR", counterparty: "Bank transfer · Revolut •••• 5517", direction: "in", daysAgo: 9 }),
    mk({ type: "convert", amount: 110_428_00, currency: "EUR", counterparty: "USD → EUR", direction: "in", daysAgo: 7,
      fx: { fromCurrency: "USD", toCurrency: "EUR", rate: 0.9208, sourceAmount: 120_000_00, destAmount: 110_428_00 }, fee: 48_000_00 / 100 }),
    mk({ type: "send", amount: 1_546_200_000_00 / 1000, currency: "NGN", counterparty: "Amara Obi", counterpartyDetail: "NGN bank account •••• 8291", direction: "out", daysAgo: 6, fee: 5_000_00 / 10,
      fx: { fromCurrency: "USD", toCurrency: "NGN", rate: 1545.1, sourceAmount: 100_000_00, destAmount: 1_545_100_000_00 / 1000 } }),
    mk({ type: "card", amount: 42_80, currency: "USD", counterparty: "Breeze Mart", counterpartyDetail: "Groceries", direction: "out", daysAgo: 4, cardId: "seed", category: "Groceries" }),
    mk({ type: "card", amount: 4_900_00 / 100, currency: "NGN", counterparty: "Lagos Coffee Co.", counterpartyDetail: "Cafés", direction: "out", daysAgo: 2, cardId: "seed", category: "Cafés" }),
    mk({ type: "receive", amount: 25_000_00, currency: "USD", counterparty: "Maya Chen", counterpartyDetail: "Elsewhere user", direction: "in", daysAgo: 1 })
  );

  const accounts: Account[] = [
    { id: "acct_USD", currency: "USD", available: 820_000_00 - 120_000_00 - 100_000_00 - 42_80 + 25_000_00 + 40_00, held: 0, pending: 0, status: "active" },
    { id: "acct_EUR", currency: "EUR", available: 120_000_00 + 110_428_00, held: 0, pending: 0, status: "active" },
    { id: "acct_NGN", currency: "NGN", available: 342_000_000_00 + 1_546_200_000_00 / 1000 - 4_900_00 / 100, held: 0, pending: 0, status: "active" },
    { id: "acct_GBP", currency: "GBP", available: 0, held: 0, pending: 0, status: "coming_soon" },
  ];

  set({ accounts, transactions: hist, limits: seedLimits().map((l) => l.kind === "daily_send" ? { ...l, used: 100_000_00 } : l) });
  get().pushTrace({ stage: "Ledger", detail: "Historical demo entries posted across 3 accounts", kind: "info" });
}

/* ------------------------------------------------------------------ */
/* selectors / helpers                                                 */
/* ------------------------------------------------------------------ */

export function totalValueUSD(s: AppState): number {
  let total = 0;
  for (const a of s.accounts) {
    if (a.status === "coming_soon") continue;
    const amount = a.available + a.held + a.pending;
    if (!amount) continue;
    total += convertMinor(amount, a.currency === "USD" ? 1 : liveRate(a.currency, "USD"), 2);
  }
  return total;
}

export function homeStateOf(s: AppState): HomeState {
  if (s.restrictedMode) return "restricted";
  if (s.incidentMode) return "incident";
  const hasFunds = s.accounts.some((a) => a.available + a.held + a.pending > 0);
  if (!s.onboarded) return "new_user";
  if (!hasFunds) return "new_user";
  if (s.accounts.every((a) => a.available + a.held + a.pending === 0)) return "zero_balance";
  return "normal";
}
