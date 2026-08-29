"use client";

/** Shared helpers for desktop panel (avoids circular imports). */
export { useApp } from "@/lib/app-context";
export type { Route, Tab } from "@/lib/app-context";

export function totalInUSDClient(accounts: { currency: string; available: number; held: number; pending: number; status?: string }[]): number {
  const RATES: Record<string, number> = { USD: 1, EUR: 1.0854, NGN: 0.000647, GBP: 1.2752 };
  return accounts.reduce((acc, a) => {
    if (a.status === "coming_soon") return acc;
    return acc + Math.round((a.available + a.held + a.pending) * (RATES[a.currency] ?? 1));
  }, 0);
}
