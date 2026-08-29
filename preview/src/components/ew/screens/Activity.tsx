"use client";

/** Activity (§17), Transaction details (§18–20, §30, §36–37), Recipients (§15–16), Search (§68) */
import React, { useState } from "react";
import { useApp } from "@/lib/app-context";
import { api, Txn } from "@/lib/api";
import { CURRENCIES } from "@/lib/currencies";
import {
  Avatar, CardBox, EmptyState, Field, Money, PrimaryButton, ScreenHeader, SectionTitle, StatusBadge, Timeline, dateLong, fmt, fmtRate,
} from "../primitives";
import { TxnRow } from "./Home";
import { DISPUTE_CATEGORIES } from "@/lib/demo-constants";

const FILTERS = [
  { id: "all", label: "All" },
  { id: "payments", label: "Payments" },
  { id: "transfers", label: "Transfers" },
  { id: "fx", label: "FX" },
  { id: "card", label: "Cards" },
  { id: "deposits", label: "Deposits" },
  { id: "withdrawals", label: "Withdrawals" },
];

export function ActivityScreen({ initialFilter }: { initialFilter?: string }) {
  const { txns, go, back } = useApp();
  const [filter, setFilter] = useState(initialFilter ?? "all");

  const filtered = txns.filter((t) => {
    if (filter === "all") return true;
    if (filter === "payments") return ["merchant", "receive"].includes(t.type);
    if (filter === "transfers") return t.type === "send";
    if (filter === "fx") return t.type === "convert";
    if (filter === "card") return ["card", "refund"].includes(t.type);
    if (filter === "deposits") return t.type === "deposit";
    if (filter === "withdrawals") return t.type === "withdraw";
    return true;
  });

  return (
    <div className="flex h-full flex-col">
      <ScreenHeader title="Activity" onBack={initialFilter ? back : undefined} right={
        <button onClick={() => go({ name: "search" })} aria-label="Search" className="flex h-9 w-9 items-center justify-center rounded-full text-[15px] text-[#e3c88f] hover:bg-[#16294a]">⌕</button>
      } />
      <div className="no-scrollbar flex gap-1.5 overflow-x-auto px-5 pb-3">
        {FILTERS.map((f) => (
          <button
            key={f.id}
            onClick={() => setFilter(f.id)}
            className={`shrink-0 rounded-full border px-3.5 py-1.5 text-[12px] font-medium transition-colors ${
              filter === f.id ? "border-[#c9a96e] bg-[#c9a96e]/15 text-[#e3c88f]" : "border-[rgba(201,169,110,0.14)] text-[#8f9bb3]"
            }`}
          >
            {f.label}
          </button>
        ))}
      </div>
      <div className="flex-1 overflow-y-auto slim-scroll px-5 pb-24">
        <CardBox className="divide-y divide-[#16294a] overflow-hidden">
          {filtered.length === 0 ? (
            <EmptyState icon="🧾" title="Nothing here yet" body="Try another filter, or move some money to see it appear." />
          ) : (
            filtered.map((t) => <TxnRow key={t.id} t={t} onClick={() => go({ name: "txn", id: t.id })} />)
          )}
        </CardBox>
      </div>
    </div>
  );
}

export function TxnDetailScreen({ id, onBack }: { id: string; onBack: () => void }) {
  const { txns, go, toast, refresh } = useApp();
  const t = txns.find((x) => x.id === id);
  const [expand, setExpand] = useState<string | null>("timeline");
  const [disputing, setDisputing] = useState(false);
  const [cat, setCat] = useState(DISPUTE_CATEGORIES[0]);
  const [desc, setDesc] = useState("");

  if (!t) {
    return (
      <div className="h-full">
        <ScreenHeader title="Transaction" onBack={onBack} />
        <EmptyState icon="⌛" title="Loading…" body="Fetching the transaction from the server." />
      </div>
    );
  }

  const isCardish = ["card", "merchant"].includes(t.type) && t.direction === "out";
  const canRefund = t.status === "completed" && isCardish;
  const showUnknownHelp = ["unknown", "processing", "pending"].includes(t.status);

  const TypeLabel: Record<string, string> = {
    send: "Transfer", receive: "Received", convert: "Conversion", card: "Card payment",
    deposit: "Deposit", withdraw: "Withdrawal", refund: "Refund", merchant: "Payment",
  };

  return (
    <div className="h-full overflow-y-auto slim-scroll pb-24">
      <ScreenHeader title={TypeLabel[t.type] ?? "Transaction"} onBack={onBack} />
      <div className="px-5">
        <div className="py-5 text-center">
          <Money minor={t.amount} ccy={t.currency} sign={t.direction === "in"} className={`text-[34px] font-bold tracking-tight ${t.direction === "in" ? "text-[#3ecf8e]" : "text-[#f4efe6]"}`} />
          <div className="mt-2 flex items-center justify-center gap-2">
            <StatusBadge status={t.status} />
            <span className="text-[11.5px] text-[#8f9bb3]">{dateLong(t.created_at)}</span>
          </div>
          <p className="mt-2 text-[13.5px] font-medium text-[#f4efe6]">{t.counterparty}</p>
          {t.counterparty_detail && <p className="text-[11.5px] text-[#8f9bb3]">{t.counterparty_detail}</p>}
        </div>

        {/* UNKNOWN guidance §37 */}
        {showUnknownHelp && (
          <div className="mb-4 rounded-xl border border-[#d9a441]/30 bg-[#d9a441]/10 p-3.5">
            <p className="text-[12.5px] font-semibold text-[#d9a441]">
              {t.status === "unknown" ? "We're confirming the result." : "Still in flight."}
            </p>
            <p className="mt-1 text-[11.5px] leading-relaxed text-[#8f9bb3]">
              {t.status === "unknown"
                ? "Do not retry unless instructed — retrying can create a duplicate payment. We reconcile automatically."
                : "Your money is protected while the payment partner confirms. This screen updates itself."}
            </p>
          </div>
        )}
        {t.status === "failed" && (
          <div className="mb-4 rounded-xl border border-[#e05c5c]/30 bg-[#e05c5c]/10 p-3.5">
            <p className="text-[12.5px] font-semibold text-[#e05c5c]">Payment failed</p>
            <p className="mt-1 text-[11.5px] leading-relaxed text-[#8f9bb3]">{t.failure_reason ?? "The payment could not be completed."}</p>
          </div>
        )}

        <CardBox className="overflow-hidden">
          <Acc label="Status" value={<StatusBadge status={t.status} />} />
          <Acc label="Reference" value={<span className="tnum">{t.reference}</span>} />
          {t.fx && (
            <>
              <Acc label="Original amount" value={fmt(t.fx.source_amount, t.fx.from_currency)} />
              <Acc label="Settles in" value={fmt(t.amount, t.currency)} />
              <Acc label="FX rate" value={`1 ${t.fx.from_currency} = ${fmtRate(t.fx.rate)} ${t.fx.to_currency}`} />
            </>
          )}
          {t.fee > 0 && <Acc label="Fee" value={fmt(t.fee, t.fx?.from_currency ?? t.currency)} />}
          <Acc label="Funding currency" value={t.fx?.from_currency ?? t.currency} />
        </CardBox>

        <div className="mt-4 space-y-2">
          <Expand id="timeline" title="Timeline" expand={expand} setExpand={setExpand}>
            <Timeline steps={t.timeline} />
          </Expand>
          <Expand id="receipt" title="Receipt" expand={expand} setExpand={setExpand}>
            <div className="space-y-2 text-[12.5px] text-[#8f9bb3]">
              <p>Elsewhere transaction ID: <span className="tnum text-[#f4efe6]">{t.id}</span></p>
              <p>Amount: <span className="text-[#f4efe6]">{fmt(t.amount, t.currency)} {t.currency}</span>{t.fee > 0 && <> · fee {fmt(t.fee, t.fx?.from_currency ?? t.currency)}</>}</p>
              <p>Counterparty: <span className="text-[#f4efe6]">{t.counterparty}</span></p>
              <p>Date: <span className="text-[#f4efe6]">{dateLong(t.completed_at ?? t.created_at)}</span></p>
              <button onClick={() => toast({ title: "Receipt shared", desc: "PDF receipt export is simulated in this prototype.", kind: "info" })} className="mt-1 text-[12px] font-semibold text-[#e3c88f]">
                Share / download receipt →
              </button>
            </div>
          </Expand>
        </div>

        <div className="mt-5 space-y-2">
          {canRefund && (
            <button
              onClick={async () => {
                try {
                  await api.refundSim(t.id);
                  toast({ title: "Refund received", desc: "A new linked financial event was credited.", kind: "ok" });
                  refresh();
                } catch { /* ignore */ }
              }}
              className="w-full rounded-xl border border-[#3ecf8e]/30 bg-[#3ecf8e]/10 py-3 text-[13px] font-semibold text-[#3ecf8e]"
            >
              Simulate merchant refund (demo)
            </button>
          )}
          {isCardish && (
            <button onClick={() => setDisputing(!disputing)} className="w-full rounded-xl border border-[rgba(201,169,110,0.25)] py-3 text-[13px] font-semibold text-[#e3c88f]">
              Report a problem
            </button>
          )}
          <button onClick={() => go({ name: "support" })} className="w-full rounded-xl border border-[rgba(201,169,110,0.25)] py-3 text-[13px] font-semibold text-[#e3c88f]">
            Get support
          </button>
          <p className="px-1 pt-1 text-[10.5px] leading-relaxed text-[#8f9bb3]">
            Support cases attach this transaction automatically — you never have to paste an ID.
          </p>
        </div>

        {disputing && (
          <CardBox className="ew-fade-up mt-4 space-y-3 p-4">
            <p className="text-[13px] font-semibold text-[#f4efe6]">What's wrong?</p>
            <div className="grid grid-cols-2 gap-2">
              {DISPUTE_CATEGORIES.map((c) => (
                <button key={c} onClick={() => setCat(c)} className={`rounded-lg border px-2.5 py-2 text-[11.5px] ${cat === c ? "border-[#c9a96e] bg-[#c9a96e]/10 text-[#e3c88f]" : "border-[rgba(201,169,110,0.14)] text-[#8f9bb3]"}`}>
                  {c}
                </button>
              ))}
            </div>
            <Field label="Tell us more" value={desc} onChange={setDesc} placeholder="What happened?" />
            <PrimaryButton
              onClick={async () => {
                try {
                  await api.dispute({ txn_id: t.id, category: cat, description: desc });
                  toast({ title: "Dispute opened", desc: "A case was created with this transaction attached.", kind: "ok" });
                  setDisputing(false); setDesc("");
                  refresh();
                } catch { /* ignore */ }
              }}
            >
              Submit dispute
            </PrimaryButton>
          </CardBox>
        )}
      </div>
    </div>
  );
}

function Acc({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between border-b border-[#16294a] px-4 py-2.5 last:border-0">
      <span className="text-[12.5px] text-[#8f9bb3]">{label}</span>
      <span className="tnum text-[13px] font-medium text-[#f4efe6]">{value}</span>
    </div>
  );
}

function Expand({ id, title, expand, setExpand, children }: { id: string; title: string; expand: string | null; setExpand: (v: string | null) => void; children: React.ReactNode }) {
  const open = expand === id;
  return (
    <CardBox className="overflow-hidden">
      <button onClick={() => setExpand(open ? null : id)} className="flex w-full items-center justify-between px-4 py-3.5">
        <span className="text-[13.5px] font-semibold text-[#f4efe6]">{title}</span>
        <span className="text-[#8f9bb3]">{open ? "−" : "+"}</span>
      </button>
      {open && <div className="border-t border-[#16294a] px-4 py-3.5">{children}</div>}
    </CardBox>
  );
}

/* ============================ RECIPIENTS ============================ */

export function RecipientsScreen() {
  const { recipients, back, toast, refresh } = useApp();
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState("");
  const [ccy, setCcy] = useState("NGN");
  const [account, setAccount] = useState("");
  const [busy, setBusy] = useState(false);

  if (!adding) {
    return (
      <div className="flex h-full flex-col">
        <ScreenHeader title="Recipients" onBack={back} />
        <div className="flex-1 overflow-y-auto slim-scroll px-5 pb-24">
          <CardBox className="divide-y divide-[#16294a] overflow-hidden">
            {recipients.map((r) => (
              <div key={r.id} className="flex items-center gap-3 px-4 py-3">
                <Avatar name={r.name} hue={r.avatar_hue} />
                <div className="flex-1">
                  <p className="text-[13.5px] font-medium text-[#f4efe6]">{r.name} {r.verified && <span className="text-[#3ecf8e]">✓</span>}</p>
                  <p className="text-[11px] text-[#8f9bb3]">{r.detail}</p>
                </div>
              </div>
            ))}
          </CardBox>
          <button onClick={() => setAdding(true)} className="mt-3 w-full rounded-xl border border-dashed border-[rgba(201,169,110,0.3)] py-3.5 text-[13px] font-medium text-[#e3c88f]">
            + Add external recipient
          </button>
          <p className="mt-3 px-1 text-[11px] leading-relaxed text-[#8f9bb3]">
            The recipient never needs Elsewhere — you experience one workflow, we deliver to their bank,
            wallet or mobile-money rail (§14).
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-full flex-col">
      <ScreenHeader title="New recipient" onBack={() => setAdding(false)} />
      <div className="flex-1 overflow-y-auto slim-scroll px-5 pb-6">
        <div className="space-y-4">
          <Field label="Full name" value={name} onChange={setName} placeholder="John Doe" />
          <div>
            <span className="mb-1.5 block text-[11px] font-medium uppercase tracking-wider text-[#8f9bb3]">Currency</span>
            <div className="flex gap-1.5">
              {["NGN", "EUR", "USD"].map((c) => (
                <button key={c} onClick={() => setCcy(c)} className={`h-11 flex-1 rounded-xl border text-[13px] font-semibold ${ccy === c ? "border-[#c9a96e] bg-[#c9a96e]/10 text-[#e3c88f]" : "border-[rgba(201,169,110,0.16)] text-[#8f9bb3]"}`}>
                  {CURRENCIES[c].flag} {c}
                </button>
              ))}
            </div>
          </div>
          <Field label="Account number" value={account} onChange={(v) => setAccount(v.replace(/\D/g, "").slice(0, 10))} placeholder="0123456789" inputMode="numeric" />
          <p className="rounded-xl border border-[rgba(201,169,110,0.16)] bg-[#0f2038] p-3.5 text-[11.5px] leading-relaxed text-[#8f9bb3]">
            Recipient details are validated against the supported rail before first transfer (§15). If details
            ever change materially, we revalidate and ask you to confirm again (§16).
          </p>
          <PrimaryButton
            loading={busy}
            disabled={!name.trim() || account.length < 6}
            onClick={async () => {
              setBusy(true);
              try {
                await api.addRecipient({
                  name, kind: ccy === "NGN" ? "bank" : "bank", currency: ccy,
                  detail: `${ccy} bank account •••• ${account.slice(-4)}`,
                  last4: account.slice(-4), bank: ccy === "NGN" ? "GTBank" : ccy === "EUR" ? "Santander" : "Chase",
                });
                toast({ title: "Recipient saved", desc: "Validation queued before first transfer.", kind: "ok" });
                refresh();
                setAdding(false);
              } catch { /* ignore */ }
              setBusy(false);
            }}
          >
            Save recipient
          </PrimaryButton>
        </div>
      </div>
    </div>
  );
}

/* ============================ SEARCH (§68) ============================ */

export function SearchScreen() {
  const { txns, recipients, back, go } = useApp();
  const [q, setQ] = useState("");
  const tq = q.toLowerCase();
  const txnHits = q.length > 0 ? txns.filter((t) => t.counterparty.toLowerCase().includes(tq) || t.reference.toLowerCase().includes(tq) || t.currency.toLowerCase() === tq).slice(0, 8) : [];
  const rcpHits = q.length > 0 ? recipients.filter((r) => r.name.toLowerCase().includes(tq)) : [];

  return (
    <div className="flex h-full flex-col">
      <ScreenHeader title="Search" onBack={back} />
      <div className="px-5">
        <Field label="" value={q} onChange={setQ} placeholder="Transactions, recipients, currencies…" autoFocus />
      </div>
      <div className="flex-1 overflow-y-auto slim-scroll px-5 pb-24 pt-4">
        {q.length === 0 ? (
          <EmptyState icon="⌕" title="Search everywhere" body="Find transactions, recipients and currencies from one place." />
        ) : (
          <div className="space-y-4">
            {rcpHits.length > 0 && (
              <div>
                <SectionTitle>Recipients</SectionTitle>
                <CardBox className="divide-y divide-[#16294a] overflow-hidden">
                  {rcpHits.map((r) => (
                    <div key={r.id} className="flex items-center gap-3 px-4 py-3">
                      <Avatar name={r.name} hue={r.avatar_hue} size={30} />
                      <div className="flex-1">
                        <p className="text-[13px] font-medium text-[#f4efe6]">{r.name}</p>
                        <p className="text-[11px] text-[#8f9bb3]">{r.detail}</p>
                      </div>
                      <button onClick={() => go({ name: "send" })} className="text-[12px] font-semibold text-[#e3c88f]">Send</button>
                    </div>
                  ))}
                </CardBox>
              </div>
            )}
            <div>
              <SectionTitle>Transactions</SectionTitle>
              <CardBox className="divide-y divide-[#16294a] overflow-hidden">
                {txnHits.length === 0 ? (
                  <p className="px-4 py-6 text-center text-[12px] text-[#8f9bb3]">No transactions match “{q}”.</p>
                ) : (
                  txnHits.map((t) => <TxnRow key={t.id} t={t} onClick={() => go({ name: "txn", id: t.id })} />)
                )}
              </CardBox>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
