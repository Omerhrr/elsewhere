"use client";

import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { api, ApiError, Me, Account, Txn, Card, Notif, Recipient, Case, Pool, LPPosition, LPTransaction, TraceItem, setToken, token } from "@/lib/api";

export interface Toast {
  id: number;
  title: string;
  desc?: string;
  kind: "ok" | "info" | "warn" | "error";
}

export type Route =
  | { name: "home" }
  | { name: "account"; currency: string }
  | { name: "send" }
  | { name: "receive" }
  | { name: "convert" }
  | { name: "add-money" }
  | { name: "withdraw" }
  | { name: "recipients" }
  | { name: "activity"; filter?: string }
  | { name: "txn"; id: string }
  | { name: "search" }
  | { name: "card-new"; kind: "virtual" | "physical" }
  | { name: "card"; id: string }
  | { name: "merchant" }
  | { name: "verification" }
  | { name: "security" }
  | { name: "notifications" }
  | { name: "notif-prefs" }
  | { name: "limits" }
  | { name: "support" }
  | { name: "case"; id: string }
  | { name: "legal" }
  | { name: "lp" }
  | { name: "lp-onboarding" }
  | { name: "lp-pools" }
  | { name: "lp-deposit"; poolId: string }
  | { name: "lp-position"; positionId: string }
  | { name: "lp-withdraw"; positionId: string };

export type Tab = "home" | "payments" | "cards" | "activity" | "profile";

interface AppData {
  me: Me | null;
  accounts: Account[];
  txns: Txn[];
  cards: Card[];
  notifs: Notif[];
  recipients: Recipient[];
  cases: Case[];
  pools: Pool[];
  lpPositions: LPPosition[];
  lpTxns: LPTransaction[];
  trace: TraceItem[];
  loading: boolean;
  authed: boolean;
}

interface AppCtx extends AppData {
  /* nav */
  tab: Tab;
  setTab: (t: Tab) => void;
  stack: Route[];
  go: (r: Route) => void;
  back: () => void;
  resetToTab: () => void;
  /* toasts */
  toasts: Toast[];
  toast: (t: Omit<Toast, "id">) => void;
  /* data ops */
  refresh: () => Promise<void>;
  logout: () => void;
  handleAuthed: (t: string) => void;
  obDone: boolean;
  completeOnboarding: () => void;
}

const Ctx = createContext<AppCtx | null>(null);

let toastSeq = 0;

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [data, setData] = useState<AppData>({
    me: null,
    accounts: [],
    txns: [],
    cards: [],
    notifs: [],
    recipients: [],
    cases: [],
    pools: [],
    lpPositions: [],
    lpTxns: [],
    trace: [],
    loading: true,
    authed: false,
  });
  const [tab, setTabState] = useState<Tab>("home");
  const [stack, setStack] = useState<Route[]>([]);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [obDone, setObDone] = useState<boolean>(() =>
    typeof window !== "undefined" ? localStorage.getItem("ew_ob_done") === "1" : false
  );
  const authedRef = useRef(false);
  const inflight = useRef(false);

  const toast = useCallback((t: Omit<Toast, "id">) => {
    const id = ++toastSeq;
    setToasts((prev) => [...prev.slice(-2), { ...t, id }]);
    setTimeout(() => setToasts((prev) => prev.filter((x) => x.id !== id)), 3800);
  }, []);

  const refresh = useCallback(async () => {
    if (!token()) {
      setData((d) => ({ ...d, authed: false, loading: false }));
      return;
    }
    if (inflight.current) return;
    inflight.current = true;
    try {
      const [me, accounts, txns, cards, notifs, recipients, cases, pools, lpPositions, lpTxns, trace] =
        await Promise.all([
          api.me(),
          api.accounts(),
          api.txns(),
          api.cards(),
          api.notifications(),
          api.recipients(),
          api.cases(),
          api.pools(),
          api.lpPositions(),
          api.lpTxns(),
          api.trace(),
        ]);
      authedRef.current = true;
      setData({
        me,
        accounts: accounts.accounts,
        txns: txns.transactions,
        cards: cards.cards,
        notifs: notifs.notifications,
        recipients: recipients.recipients,
        cases: cases.cases,
        pools: pools.pools,
        lpPositions: lpPositions.positions,
        lpTxns: lpTransactionsSafe(lpTxns),
        trace: trace.trace,
        loading: false,
        authed: true,
      });
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) {
        setToken(null);
        authedRef.current = false;
        setData((d) => ({ ...d, authed: false, loading: false }));
      }
    } finally {
      inflight.current = false;
    }
  }, []);

  useEffect(() => {
    refresh();
    const iv = setInterval(refresh, 2500);
    return () => clearInterval(iv);
  }, [refresh]);

  const handleAuthed = useCallback(
    (t: string) => {
      setToken(t);
      authedRef.current = true;
      setStack([]);
      setTabState("home");
      refresh();
    },
    [refresh]
  );

  const logout = useCallback(() => {
    setToken(null);
    authedRef.current = false;
    localStorage.removeItem("ew_ob_done");
    setObDone(false);
    setData({
      me: null,
      accounts: [],
      txns: [],
      cards: [],
      notifs: [],
      recipients: [],
      cases: [],
      pools: [],
      lpPositions: [],
      lpTxns: [],
      trace: [],
      loading: false,
      authed: false,
    });
    setStack([]);
    setTabState("home");
  }, []);

  const setTab = useCallback((t: Tab) => {
    setTabState(t);
    setStack([]);
  }, []);

  const go = useCallback((r: Route) => setStack((s) => [...s, r]), []);
  const back = useCallback(() => setStack((s) => s.slice(0, -1)), []);
  const resetToTab = useCallback(() => setStack([]), []);

  const completeOnboarding = useCallback(() => {
    localStorage.setItem("ew_ob_done", "1");
    setObDone(true);
    refresh();
  }, [refresh]);

  return (
    <Ctx.Provider
      value={{ ...data, tab, setTab, stack, go, back, resetToTab, toasts, toast, refresh, logout, handleAuthed, obDone, completeOnboarding }}
    >
      {children}
    </Ctx.Provider>
  );
}

function lpTransactionsSafe(t: { transactions: LPTransaction[] }): LPTransaction[] {
  return t.transactions ?? [];
}

export function useApp(): AppCtx {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error("useApp outside provider");
  return ctx;
}
