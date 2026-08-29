"use client";

/** Home — §7 command center + §79 states; Account — §8 balance semantics */
import React, { useMemo } from "react";
import { useApp } from "@/lib/app-context";
import { Txn } from "@/lib/api";
import { CURRENCIES, COMING_SOON } from "@/lib/currencies";
import {
  Avatar, CardBox, EmptyState, GhostButton, Money, ScreenHeader, SectionTitle,
  StatusBadge, fmt, timeAgo,
} from "../primitives";

const USD_RATES: Record<string, number> = { USD: 1, EUR: 1.0854, NGN: 0.000647, GBP: 1.2752 };

export function totalInUSD(accounts: { currency: string; available: number; held: number; pending: number }[]): number {
  return accounts.reduce((acc, a) => {
    if (a.status === "coming_soon") return acc;
    return acc + Math.round((a.available + a.held + a.pending) * (USD_RATES[a.currency] ?? 1));
  }, 0);
}

const TXN_ICON: Record<string, string> = {
  send: "↑", receive: "↓", convert: "⇄", card: "▣", deposit: "+", withdraw: "−",
  refund: "↺", merchant: "▣", lp_deposit: "◆", lp_withdraw: "◇",
};

export function TxnRow({ t, onClick }: { t: Txn; onClick?: () => void }) {
  const incoming = t.direction === "in";
  return (
    <button onClick={onClick} className="flex w-full items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-[#16294a]/50">
      <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-[15px] ${incoming ? "bg-[#3ecf8e]/12 text-[#3ecf8e]" : "bg-[#16294a] text-[#e3c88f]"}`} aria-hidden>
        {TXN_ICON[t.type] ?? "•"}
      </div>
      <div className="min-w-0 flex-1">
        <p className="truncate text-[13.5px] font-medium text-[#f4efe6]">{t.counterparty}</p>
        <p className="truncate text-[11px] text-[#8f9bb3]">{t.counterparty_detail ?? t.type} · {timeAgo(t.created_at)}</p>
      </div>
      <div className="text-right">
        <Money minor={t.amount} ccy={t.currency} sign={incoming} className={`block text-[13.5px] font-semibold ${incoming ? "text-[#3ecf8e]" : "text-[#f4efe6]"}`} />
        <div className="mt-0.5"><StatusBadge status={t.status} small /></div>
      </div>
    </button>
  );
}

function Greeting(): string {
  const h = new Date().getHours();
  if (h < 12) return "Good morning";
  if (h < 17) return "Good afternoon";
  return "Good evening";
}

export function HomeScreen() {
  const { me, accounts, txns, go, setTab } = useApp();
  const state = me?.home_state ?? "new_user";
  const total = useMemo(() => totalInUSD(accounts), [accounts]);
  const activeAccounts = accounts.filter((a) => a.status !== "coming_soon");
  const recent = txns.slice(0, 4);

  return (
    <div className="h-full overflow-y-auto slim-scroll pb-24">
      {/* header §7.1 */}
      <div className="flex items-center justify-between px-5 pt-5">
        <div>
          <p className="text-[12px] text-[#8f9bb3]">{Greeting()},</p>
          <h1 className="text-[19px] font-bold tracking-tight text-[#f4efe6]">{me?.profile.first_name ?? "there"}</h1>
        </div>
        <div className="flex items-center gap-2">
          <button onClick={() => go({ name: "notifications" })} aria-label="Notifications" className="relative flex h-10 w-10 items-center justify-center rounded-full border border-[rgba(201,169,110,0.2)] bg-[#0f2038] text-[15px]">
            🔔
            {(me?.unread_notifications ?? 0) > 0 && (
              <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#c9a96e] px-1 text-[9px] font-bold text-[#0a1628]">
                {me!.unread_notifications > 9 ? "9+" : me!.unread_notifications}
              </span>
            )}
          </button>
          <button onClick={() => setTab("profile")} aria-label="Profile" className="h-10 w-10 overflow-hidden rounded-full ring-1 ring-[rgba(201,169,110,0.3)]">
            <Avatar name={`${me?.profile.first_name ?? "E"} ${me?.profile.last_name ?? ""}`} hue={42} size={40} />
          </button>
        </div>
      </div>

      {/* §79 state banners */}
      {state === "restricted" && (
        <div className="mx-5 mt-4 rounded-xl border border-[#e05c5c]/30 bg-[#e05c5c]/10 p-3.5">
          <p className="text-[12.5px] font-semibold text-[#e05c5c]">! Some features are temporarily unavailable.</p>
          <p className="mt-1 text-[11.5px] text-[#8f9bb3]">We're reviewing your account. Your money is safe.</p>
          <button onClick={() => go({ name: "verification" })} className="mt-2 text-[12px] font-semibold text-[#e3c88f]">Review account →</button>
        </div>
      )}
      {state === "incident" && (
        <div className="mx-5 mt-4 rounded-xl border border-[#d9a441]/30 bg-[#d9a441]/10 p-3.5">
          <p className="text-[12.5px] font-semibold text-[#d9a441]">● Some transfers may be delayed.</p>
          <p className="mt-1 text-[11.5px] text-[#8f9bb3]">A partner rail is slower than usual. Statuses update automatically.</p>
        </div>
      )}

      {/* total value §7.2 */}
      <div className="px-5 pt-6">
        <p className="text-[11px] font-medium uppercase tracking-[0.14em] text-[#8f9bb3]">
          {activeAccounts.length > 1 ? "Total estimated value" : "Total balance"}
        </p>
        <p className="tnum mt-1 text-[34px] font-bold tracking-tight text-[#f4efe6]">
          {fmt(total, "USD")}
          <span className="ml-1 align-middle text-[12px] font-normal text-[#8f9bb3]">USD equiv.</span>
        </p>
        <p className="mt-1 text-[10.5px] text-[#8f9bb3]/70">Aggregated display value — not a separate balance.</p>
      </div>

      {/* new user journey §79/§80 */}
      {state === "new_user" && (
        <div className="mx-5 mt-5 rounded-2xl border border-[rgba(201,169,110,0.25)] bg-gradient-to-b from-[#16294a] to-[#0f2038] p-4">
          <p className="text-[14px] font-semibold text-[#e3c88f]">Welcome to Elsewhere 👋</p>
          <div className="mt-3 space-y-2.5">
            <ChecklistItem done={me?.profile.verification === "verified"} label="Verify your account" onClick={() => go({ name: "verification" })} />
            <ChecklistItem done={activeAccounts.some((a) => a.available > 0)} label="Add money" onClick={() => go({ name: "add-money" })} />
            <ChecklistItem done={false} label="Explore your currency accounts" onClick={() => setTab("home")} />
          </div>
        </div>
      )}
      {state === "zero_balance" && (
        <div className="mx-5 mt-5 flex items-center justify-between rounded-2xl border border-[rgba(201,169,110,0.2)] bg-[#0f2038] p-4">
          <p className="text-[13px] text-[#8f9bb3]">Your balances are empty.</p>
          <button onClick={() => go({ name: "add-money" })} className="rounded-lg bg-[#c9a96e] px-3.5 py-2 text-[12px] font-semibold text-[#0a1628]">Add money</button>
        </div>
      )}

      {/* quick actions §7.4 */}
      <div className="mt-6 grid grid-cols-4 gap-2 px-5">
        {[
          { label: "Send", icon: "↑", tab: "payments" as const, go: () => go({ name: "send" }) },
          { label: "Receive", icon: "↓", tab: "payments" as const, go: () => go({ name: "receive" }) },
          { label: "Convert", icon: "⇄", tab: "payments" as const, go: () => go({ name: "convert" }) },
          { label: "Pay", icon: "▣", tab: "payments" as const, go: () => go({ name: "merchant" }) },
        ].map((a) => (
          <button key={a.label} onClick={a.go} className="flex flex-col items-center gap-1.5 rounded-2xl border border-[rgba(201,169,110,0.14)] bg-[#0f2038] py-3.5 transition-colors hover:border-[rgba(201,169,110,0.4)]">
            <span className="text-[17px] text-[#c9a96e]" aria-hidden>{a.icon}</span>
            <span className="text-[11px] font-medium text-[#f4efe6]">{a.label}</span>
          </button>
        ))}
      </div>
      <div className="mt-2 grid grid-cols-3 gap-2 px-5">
        {[
          { label: "Add money", go: () => go({ name: "add-money" }) },
          { label: "Withdraw", go: () => go({ name: "withdraw" }) },
          { label: "Cards", go: () => setTab("cards") },
        ].map((a) => (
          <button key={a.label} onClick={a.go} className="rounded-xl border border-[rgba(201,169,110,0.1)] bg-[#0b1830] py-2.5 text-[11.5px] font-medium text-[#8f9bb3] transition-colors hover:text-[#e3c88f]">
            {a.label}
          </button>
        ))}
      </div>

      {/* currency accounts §7.3 */}
      <div className="mt-6 px-5">
        <SectionTitle action={<button onClick={() => setTab("home")} className="text-[11px] text-[#c9a96e]">Manage</button>}>Currency accounts</SectionTitle>
        <div className="space-y-2">
          {activeAccounts.map((a) => (
            <CardBox key={a.id} onClick={() => go({ name: "account", currency: a.currency })} className="flex items-center gap-3.5 p-4">
              <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#16294a] text-xl" aria-hidden>{CURRENCIES[a.currency]?.flag}</span>
              <div className="flex-1">
                <p className="text-[14px] font-semibold text-[#f4efe6]">{a.currency}</p>
                <p className="text-[11px] text-[#8f9bb3]">{CURRENCIES[a.currency]?.name}</p>
              </div>
              <div className="text-right">
                <Money minor={a.available} ccy={a.currency} className="block text-[15px] font-bold text-[#f4efe6]" />
                {(a.held > 0 || a.pending > 0) && (
                  <p className="tnum mt-0.5 text-[10px] text-[#d9a441]">
                    {a.held > 0 && `held ${fmt(a.held, a.currency)}  `}{a.pending > 0 && `pending ${fmt(a.pending, a.currency)}`}
                  </p>
                )}
              </div>
            </CardBox>
          ))}
          {COMING_SOON.map((c) => (
            <CardBox key={c} className="flex items-center gap-3.5 p-4 opacity-55">
              <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#16294a] text-xl" aria-hidden>{CURRENCIES[c]?.flag}</span>
              <div className="flex-1">
                <p className="text-[14px] font-semibold text-[#f4efe6]">{c}</p>
                <p className="text-[11px] text-[#8f9bb3]">{CURRENCIES[c]?.name}</p>
              </div>
              <span className="rounded-full border border-[#8f9bb3]/30 px-2.5 py-1 text-[10px] text-[#8f9bb3]">Coming soon</span>
            </CardBox>
          ))}
        </div>
      </div>

      {/* recent activity §7.5 */}
      <div className="mt-6 px-5">
        <SectionTitle action={<button onClick={() => setTab("activity")} className="text-[11px] text-[#c9a96e]">See all</button>}>Recent activity</SectionTitle>
        <CardBox className="divide-y divide-[#16294a] overflow-hidden">
          {recent.length === 0 ? (
            <EmptyState icon="🧾" title="No activity yet" body="Your transactions will appear here the moment money moves." />
          ) : (
            recent.map((t) => <TxnRow key={t.id} t={t} onClick={() => go({ name: "txn", id: t.id })} />)
          )}
        </CardBox>
      </div>
    </div>
  );
}

function ChecklistItem({ done, label, onClick }: { done: boolean; label: string; onClick: () => void }) {
  return (
    <button onClick={onClick} className="flex w-full items-center gap-3 rounded-xl bg-[#0a1628]/60 px-3.5 py-2.5 text-left">
      <span className={`flex h-5 w-5 items-center justify-center rounded-full text-[10px] font-bold ${done ? "bg-[#3ecf8e]/20 text-[#3ecf8e]" : "border border-[#8f9bb3]/40 text-transparent"}`} aria-hidden>✓</span>
      <span className={`flex-1 text-[13px] ${done ? "text-[#8f9bb3] line-through" : "text-[#f4efe6]"}`}>{label}</span>
      <span className="text-[#c9a96e]">→</span>
    </button>
  );
}

export function AccountScreen({ currency, onBack }: { currency: string; onBack: () => void }) {
  const { accounts, txns, go } = useApp();
  const acct = accounts.find((a) => a.currency === currency);
  if (!acct) return <EmptyState icon="⚠" title="Account unavailable" body="This currency account doesn't exist." />;
  const total = acct.available + acct.held + acct.pending;
  const rows = txns.filter((t) => t.currency === currency || t.fx?.from_currency === currency);

  return (
    <div className="h-full overflow-y-auto slim-scroll pb-24">
      <ScreenHeader title={`${currency} Account`} onBack={onBack} />
      <div className="px-5 pt-2">
        <p className="text-[11px] font-medium uppercase tracking-[0.14em] text-[#8f9bb3]">Available</p>
        <Money minor={acct.available} ccy={currency} className="mt-1 block text-[32px] font-bold tracking-tight text-[#f4efe6]" />
        {/* §8.1 balance semantics */}
        <CardBox className="mt-4 divide-y divide-[#16294a]">
          {[
            { label: "Available", v: acct.available, hint: "Ready to use right now" },
            { label: "Held", v: acct.held, hint: "Authorization holds & pending captures" },
            { label: "Pending", v: acct.pending, hint: "On its way — not yet usable" },
            { label: "Total", v: total, hint: "Available + Held + Pending", bold: true },
          ].map((r) => (
            <div key={r.label} className="flex items-center justify-between px-4 py-3">
              <div>
                <p className={`text-[13px] ${r.bold ? "font-semibold text-[#f4efe6]" : "text-[#f4efe6]"}`}>{r.label}</p>
                <p className="text-[10.5px] text-[#8f9bb3]">{r.hint}</p>
              </div>
              <Money minor={r.v} ccy={currency} className={`text-[14px] font-semibold ${r.label === "Held" || r.label === "Pending" ? "text-[#d9a441]" : "text-[#f4efe6]"}`} />
            </div>
          ))}
        </CardBox>

        <div className="mt-4 grid grid-cols-2 gap-2">
          <GhostButton onClick={() => go({ name: "send" })}>Send</GhostButton>
          <GhostButton onClick={() => go({ name: "receive" })}>Receive</GhostButton>
          <GhostButton onClick={() => go({ name: "convert" })}>Convert</GhostButton>
          <GhostButton onClick={() => go({ name: "add-money" })}>Add money</GhostButton>
        </div>
        <div className="mt-2">
          <GhostButton className="w-full" onClick={() => go({ name: "withdraw" })}>Withdraw</GhostButton>
        </div>
      </div>

      <div className="mt-6 px-5">
        <SectionTitle>Activity</SectionTitle>
        <CardBox className="divide-y divide-[#16294a] overflow-hidden">
          {rows.length === 0 ? (
            <EmptyState icon="🧾" title="Nothing yet" body={`No ${currency} activity in this period.`} />
          ) : (
            rows.slice(0, 10).map((t) => <TxnRow key={t.id} t={t} onClick={() => go({ name: "txn", id: t.id })} />)
          )}
        </CardBox>
      </div>
    </div>
  );
}
