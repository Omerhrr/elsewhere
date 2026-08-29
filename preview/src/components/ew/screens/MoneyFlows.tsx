"use client";

/** Convert (§11 — quote countdown + expiry), Receive (§10), Add money (§12), Withdraw (§13) */
import React, { useEffect, useMemo, useState } from "react";
import { useApp } from "@/lib/app-context";
import { api, ApiError, Quote, Txn } from "@/lib/api";
import { CURRENCIES } from "@/lib/currencies";
import {
  CardBox, Field, GhostButton, Money, PrimaryButton, ScreenHeader, SectionTitle, StatusBadge, fmt, fmtRate,
} from "../primitives";

function CcyPicker({ value, onChange, exclude, label }: { value: string; onChange: (c: string) => void; exclude?: string; label: string }) {
  const options = Object.keys(CURRENCIES).filter((c) => c !== exclude && CURRENCIES[c]);
  return (
    <label className="block">
      <span className="mb-1.5 block text-[11px] font-medium uppercase tracking-wider text-[#8f9bb3]">{label}</span>
      <div className="flex gap-1.5">
        {options.map((c) => (
          <button
            key={c}
            onClick={() => onChange(c)}
            className={`flex h-11 flex-1 items-center justify-center gap-1.5 rounded-xl border text-[13px] font-semibold transition-colors ${
              value === c ? "border-[#c9a96e] bg-[#c9a96e]/10 text-[#e3c88f]" : "border-[rgba(201,169,110,0.16)] bg-[#0f2038] text-[#8f9bb3]"
            }`}
          >
            <span aria-hidden>{CURRENCIES[c].flag}</span> {c}
          </button>
        ))}
      </div>
    </label>
  );
}

/* ============================ CONVERT (§11) ============================ */

export function ConvertFlow() {
  const { accounts, back, toast, refresh, go } = useApp();
  const [src, setSrc] = useState("USD");
  const [dst, setDst] = useState("EUR");
  const [amountStr, setAmountStr] = useState("");
  const [quote, setQuote] = useState<Quote | null>(null);
  const [result, setResult] = useState<Txn | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [secLeft, setSecLeft] = useState(0);

  const amount = Math.round(parseFloat(amountStr || "0") * 100);
  const srcAcct = accounts.find((a) => a.currency === src);

  useEffect(() => {
    if (!quote) return;
    const iv = setInterval(() => setSecLeft(Math.max(0, Math.ceil((quote.expires_at - Date.now()) / 1000))), 250);
    return () => clearInterval(iv);
  }, [quote]);

  useEffect(() => { setQuote(null); setErr(""); }, [src, dst]);

  const makeQuote = async () => {
    setBusy(true); setErr("");
    try { setQuote(await api.convertPlan({ src, dst, amount })); }
    catch (e) { setErr(e instanceof ApiError ? e.message : "Could not get a quote."); }
    finally { setBusy(false); }
  };

  const doConvert = async () => {
    if (!quote) return;
    if (Date.now() >= quote.expires_at) {
      toast({ title: "Quote expired", desc: "Never executed against an expired rate.", kind: "warn" });
      setQuote(null);
      return;
    }
    setBusy(true);
    try {
      const t = await api.convert(quote.id);
      setResult(t);
      refresh();
    } catch (e) {
      setErr(e instanceof ApiError ? e.message : "Conversion failed.");
    } finally { setBusy(false); }
  };

  if (result) {
    const done = result.status === "completed";
    return (
      <div className="flex h-full flex-col">
        <div className="flex flex-1 flex-col items-center justify-center px-8 text-center">
          <div className={`flex h-20 w-20 items-center justify-center rounded-full text-[34px] ${done ? "bg-[#3ecf8e]/15 text-[#3ecf8e]" : "bg-[#d9a441]/15 text-[#d9a441] ew-pulse"}`} aria-hidden>
            {done ? "⇄" : "●"}
          </div>
          <h2 className="mt-5 text-[20px] font-bold text-[#f4efe6]">{done ? "Converted" : "Converting…"}</h2>
          <p className="tnum mt-3 text-[15px] text-[#8f9bb3]">
            {fmt(result.fx?.source_amount ?? 0, src)} → <span className="font-bold text-[#3ecf8e]">{fmt(result.amount, dst)}</span>
          </p>
          {done && (
            <p className="mt-2 text-[12.5px] text-[#8f9bb3]">
              New {dst} balance: <Money minor={accounts.find((a) => a.currency === dst)?.available ?? 0} ccy={dst} className="font-semibold text-[#f4efe6]" />
            </p>
          )}
          <div className="mt-4"><StatusBadge status={result.status} /></div>
        </div>
        <div className="space-y-2 px-5 pb-6">
          <PrimaryButton onClick={() => { go({ name: "txn", id: result.id }); }}>View details</PrimaryButton>
          <GhostButton className="w-full" onClick={back}>Done</GhostButton>
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-full flex-col">
      <ScreenHeader title="Convert" onBack={back} />
      <div className="flex-1 overflow-y-auto slim-scroll px-5 pb-4">
        <CcyPicker label="From" value={src} onChange={setSrc} exclude={dst} />
        <div className="mt-4 text-center">
          <div className="flex items-baseline justify-center gap-1">
            <span className="text-[20px] text-[#c9a96e]">{CURRENCIES[src]?.symbol}</span>
            <input
              inputMode="decimal"
              value={amountStr}
              onChange={(e) => { setAmountStr(e.target.value.replace(/[^0-9.]/g, "")); setQuote(null); }}
              placeholder="0.00"
              className="tnum w-[180px] bg-transparent text-center text-[40px] font-bold tracking-tight text-[#f4efe6] outline-none placeholder:text-[#8f9bb3]/40"
            />
          </div>
          {srcAcct && <p className="tnum text-[11px] text-[#8f9bb3]">Available: {fmt(srcAcct.available, src)}</p>}
        </div>
        <div className="mt-3 flex justify-center">
          <button onClick={() => { const s = src; setSrc(dst); setDst(s); setAmountStr(""); }} aria-label="Swap currencies" className="flex h-9 w-9 items-center justify-center rounded-full border border-[rgba(201,169,110,0.3)] text-[#c9a96e]">⇅</button>
        </div>
        <div className="mt-3">
          <CcyPicker label="To" value={dst} onChange={setDst} exclude={src} />
        </div>

        {quote && (
          <CardBox className="ew-fade-up mt-5 px-4 py-2">
            <div className="flex items-center justify-between py-2.5">
              <span className="text-[12.5px] text-[#8f9bb3]">You receive</span>
              <Money minor={quote.dest_amount} ccy={dst} className="text-[18px] font-bold text-[#3ecf8e]" />
            </div>
            <div className="flex items-center justify-between border-t border-[#16294a] py-2">
              <span className="text-[12.5px] text-[#8f9bb3]">Guaranteed for</span>
              <span className={`tnum text-[13px] font-semibold ${secLeft <= 10 ? "text-[#e05c5c]" : "text-[#d9a441]"}`}>{secLeft}s</span>
            </div>
            <div className="flex items-center justify-between border-t border-[#16294a] py-2">
              <span className="text-[12.5px] text-[#8f9bb3]">Rate (incl. 0.45% FX)</span>
              <span className="tnum text-[13px] text-[#f4efe6]">1 {src} = {fmtRate(quote.rate)} {dst}</span>
            </div>
            <div className="flex items-center justify-between border-t border-[#16294a] py-2">
              <span className="text-[12.5px] text-[#8f9bb3]">Fee</span>
              <Money minor={quote.fee} ccy={src} className="text-[13px] text-[#f4efe6]" />
            </div>
          </CardBox>
        )}
        {err && <p className="mt-3 rounded-lg border border-[#e05c5c]/30 bg-[#e05c5c]/10 px-3 py-2 text-[12px] text-[#e05c5c]">{err}</p>}
      </div>
      <div className="px-5 pb-6">
        {!quote ? (
          <PrimaryButton onClick={makeQuote} disabled={amount <= 0} loading={busy}>Get quote</PrimaryButton>
        ) : Date.now() >= quote.expires_at ? (
          <div className="space-y-2">
            <p className="rounded-xl border border-[#d9a441]/30 bg-[#d9a441]/10 px-4 py-3 text-center text-[12.5px] text-[#d9a441]">This quote has expired.</p>
            <PrimaryButton onClick={makeQuote} loading={busy}>Get new rate</PrimaryButton>
          </div>
        ) : (
          <PrimaryButton onClick={doConvert} loading={busy}>
            Convert {fmt(quote.source_amount, src)} to {fmt(quote.dest_amount, dst)}
          </PrimaryButton>
        )}
      </div>
    </div>
  );
}

/* ============================ RECEIVE (§10) ============================ */

export function ReceiveFlow() {
  const { accounts, back, toast, refresh } = useApp();
  const [ccy, setCcy] = useState("USD");
  const [tab, setTab] = useState<"details" | "request">("details");
  const [reqName, setReqName] = useState("");
  const [reqAmount, setReqAmount] = useState("");
  const [busy, setBusy] = useState(false);
  const acct = accounts.find((a) => a.currency === ccy && a.status === "active");

  const copy = (text: string) => {
    navigator.clipboard?.writeText(text).catch(() => {});
    toast({ title: "Copied", desc: "Account details copied to clipboard.", kind: "ok" });
  };

  return (
    <div className="flex h-full flex-col">
      <ScreenHeader title="Receive" onBack={back} />
      <div className="flex-1 overflow-y-auto slim-scroll px-5 pb-6">
        <div className="grid grid-cols-2 gap-1 rounded-xl bg-[#0b1830] p-1">
          {(["details", "request"] as const).map((t) => (
            <button key={t} onClick={() => setTab(t)} className={`h-9 rounded-lg text-[12.5px] font-semibold capitalize transition-colors ${tab === t ? "bg-[#c9a96e] text-[#0a1628]" : "text-[#8f9bb3]"}`}>
              {t === "details" ? "Account details" : "Payment request"}
            </button>
          ))}
        </div>

        <div className="mt-4">
          <CcyPicker label="Currency" value={ccy} onChange={setCcy} />
        </div>

        {tab === "details" && acct && (
          <div className="ew-fade-up mt-4 space-y-3">
            <CardBox className="p-4">
              <p className="text-[11px] uppercase tracking-wider text-[#8f9bb3]">{ccy} account details</p>
              <div className="mt-3 space-y-2.5">
                {[
                  ["Account holder", "Elsewhere Europe B.V. (FBO)"],
                  ["Account number", ccy === "USD" ? "8842 1193 0042" : ccy === "EUR" ? "DE89 3704 0044 0532 0130 00" : "0123 4567 88"],
                  [ccy === "EUR" ? "BIC" : "Routing", ccy === "USD" ? "026073150" : ccy === "EUR" ? "COBADEFFXXX" : "GTBNG LA"],
                  ["Bank", ccy === "USD" ? "Community Federal Savings Bank" : ccy === "EUR" ? "Solarisbank AG" : "GTBank"],
                ].map(([k, v]) => (
                  <div key={k} className="flex items-center justify-between gap-3">
                    <span className="text-[12px] text-[#8f9bb3]">{k}</span>
                    <span className="tnum text-right text-[12.5px] font-medium text-[#f4efe6]">{v}</span>
                  </div>
                ))}
              </div>
              <div className="mt-4 grid grid-cols-2 gap-2">
                <GhostButton onClick={() => copy("Elsewhere Europe B.V. · IBAN/Account details for " + ccy)}>Copy</GhostButton>
                <GhostButton onClick={() => toast({ title: "Share sheet", desc: "Opening native share — simulated here.", kind: "info" })}>Share</GhostButton>
              </div>
            </CardBox>
            <p className="px-1 text-[11px] leading-relaxed text-[#8f9bb3]">
              Money sent to these details lands directly in your {ccy} balance. Elsewhere users can also send
              to your @handle instantly.
            </p>
            <CardBox className="p-4">
              <p className="text-[12px] font-semibold text-[#f4efe6]">Expecting money?</p>
              <p className="mt-1 text-[11.5px] leading-relaxed text-[#8f9bb3]">
                For demo purposes you can simulate an incoming Elsewhere payment and watch the whole
                pipeline — ledger credit, notification, activity — light up.
              </p>
              <PrimaryButton
                loading={busy}
                onClick={async () => {
                  setBusy(true);
                  try {
                    await api.incoming({ currency: ccy, amount: 150_000 });
                    toast({ title: "Money received", desc: `${fmt(150000, ccy)} ${ccy} credited to your balance.`, kind: "ok" });
                    refresh();
                  } catch { /* ignore */ }
                  setBusy(false);
                }}
              >
                Simulate incoming {fmt(150000, ccy)} {ccy} (demo)
              </PrimaryButton>
            </CardBox>
          </div>
        )}

        {tab === "request" && (
          <div className="ew-fade-up mt-4 space-y-4">
            <Field label="From whom" value={reqName} onChange={setReqName} placeholder="Maya Chen" />
            <Field label={`Amount (${ccy})`} value={reqAmount} onChange={(v) => setReqAmount(v.replace(/[^0-9.]/g, ""))} placeholder="500.00" inputMode="decimal" prefix={CURRENCIES[ccy]?.symbol} />
            <PrimaryButton
              disabled={!reqName.trim() || !reqAmount}
              loading={busy}
              onClick={async () => {
                setBusy(true);
                try {
                  const r = await api.paymentRequest({ name: reqName, currency: ccy, amount: Math.round(parseFloat(reqAmount) * 100) });
                  toast({ title: "Request sent", desc: r.link, kind: "ok" });
                  setReqName(""); setReqAmount("");
                  refresh();
                } catch { /* ignore */ }
                setBusy(false);
              }}
            >
              Create payment request
            </PrimaryButton>
            <p className="px-1 text-[11px] leading-relaxed text-[#8f9bb3]">
              Requests expire in 7 days and deep-link straight into a pre-filled payment for the payer.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}

/* ============================ ADD MONEY (§12) ============================ */

const METHODS = [
  { id: "bank", label: "Bank transfer", fee: "No fee", eta: "Arrives in ~15s (simulated)", icon: "🏦" },
  { id: "card", label: "Debit card", fee: "1.5% card fee", eta: "Instant (simulated)", icon: "💳" },
  { id: "local", label: "Local payment method", fee: "No fee", eta: "Fast (simulated)", icon: "📱" },
];

export function AddMoneyFlow() {
  const { accounts, back, toast, refresh, go } = useApp();
  const [ccy, setCcy] = useState("USD");
  const [amountStr, setAmountStr] = useState("");
  const [method, setMethod] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const amount = Math.round(parseFloat(amountStr || "0") * 100);
  const active = accounts.filter((a) => a.status === "active");

  const submit = async () => {
    if (!method) return;
    setBusy(true);
    try {
      const t = await api.deposit({ currency: ccy, amount, method });
      toast({
        title: method === "bank" ? "Deposit pending" : "Deposit submitted",
        desc: method === "bank" ? "Awaiting partner confirmation — you don't need to retry." : "Crediting your balance…",
        kind: method === "bank" ? "info" : "ok",
      });
      refresh();
      go({ name: "txn", id: t.id });
    } catch { /* ignore */ }
    setBusy(false);
  };

  return (
    <div className="flex h-full flex-col">
      <ScreenHeader title="Add money" onBack={back} />
      <div className="flex-1 overflow-y-auto slim-scroll px-5 pb-4">
        <CcyPicker label="Currency" value={ccy} onChange={(c) => { setCcy(c); setMethod(null); }} />
        <div className="mt-4 text-center">
          <div className="flex items-baseline justify-center gap-1">
            <span className="text-[20px] text-[#c9a96e]">{CURRENCIES[ccy]?.symbol}</span>
            <input
              inputMode="decimal"
              value={amountStr}
              onChange={(e) => setAmountStr(e.target.value.replace(/[^0-9.]/g, ""))}
              placeholder="0.00"
              className="tnum w-[180px] bg-transparent text-center text-[40px] font-bold tracking-tight text-[#f4efe6] outline-none placeholder:text-[#8f9bb3]/40"
            />
          </div>
        </div>
        <div className="mt-6">
          <SectionTitle>Choose method</SectionTitle>
          <div className="space-y-2">
            {METHODS.map((m) => (
              <button
                key={m.id}
                onClick={() => setMethod(m.id)}
                className={`flex w-full items-center gap-3 rounded-xl border p-3.5 text-left transition-colors ${method === m.id ? "border-[#c9a96e] bg-[#c9a96e]/10" : "border-[rgba(201,169,110,0.16)] bg-[#0f2038]"}`}
              >
                <span className="text-xl" aria-hidden>{m.icon}</span>
                <div className="flex-1">
                  <p className="text-[13.5px] font-medium text-[#f4efe6]">{m.label}</p>
                  <p className="text-[11px] text-[#8f9bb3]">{m.eta}</p>
                </div>
                <span className={`text-[11px] ${m.fee.startsWith("No") ? "text-[#3ecf8e]" : "text-[#d9a441]"}`}>{m.fee}</span>
              </button>
            ))}
          </div>
          <p className="mt-3 px-1 text-[11px] leading-relaxed text-[#8f9bb3]">
            Only methods available in your country are shown. Every method shows its fee and settlement
            expectation up front — no surprises after you confirm.
          </p>
        </div>
      </div>
      <div className="px-5 pb-6">
        <PrimaryButton onClick={submit} disabled={amount <= 0 || !method} loading={busy}>
          {method ? `Add ${fmt(amount, ccy)} via ${METHODS.find((m) => m.id === method)?.label}` : "Choose a method"}
        </PrimaryButton>
      </div>
    </div>
  );
}

/* ============================ WITHDRAW (§13) ============================ */

export function WithdrawFlow() {
  const { accounts, back, toast, refresh, go } = useApp();
  const [ccy, setCcy] = useState("USD");
  const [amountStr, setAmountStr] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const acct = accounts.find((a) => a.currency === ccy && a.status === "active");
  const amount = Math.round(parseFloat(amountStr || "0") * 100);
  const fee = acct ? { USD: 150, EUR: 140, NGN: 1000 }[ccy] ?? 150 : 150;

  const submit = async () => {
    setBusy(true); setErr("");
    try {
      const t = await api.withdraw({ currency: ccy, amount });
      toast({ title: "Withdrawal submitted", desc: "The payout engine selected the best rail.", kind: "ok" });
      refresh();
      go({ name: "txn", id: t.id });
    } catch (e) {
      setErr(e instanceof ApiError ? e.message : "Withdrawal failed.");
    } finally { setBusy(false); }
  };

  return (
    <div className="flex h-full flex-col">
      <ScreenHeader title="Withdraw" onBack={back} />
      <div className="flex-1 overflow-y-auto slim-scroll px-5 pb-4">
        <CcyPicker label="From" value={ccy} onChange={(c) => { setCcy(c); setAmountStr(""); }} />
        <div className="mt-4 text-center">
          <div className="flex items-baseline justify-center gap-1">
            <span className="text-[20px] text-[#c9a96e]">{CURRENCIES[ccy]?.symbol}</span>
            <input
              inputMode="decimal"
              value={amountStr}
              onChange={(e) => setAmountStr(e.target.value.replace(/[^0-9.]/g, ""))}
              placeholder="0.00"
              className="tnum w-[180px] bg-transparent text-center text-[40px] font-bold tracking-tight text-[#f4efe6] outline-none placeholder:text-[#8f9bb3]/40"
            />
          </div>
          {acct && <p className="tnum text-[11px] text-[#8f9bb3]">Available: {fmt(acct.available, ccy)}</p>}
        </div>
        <CardBox className="mt-6 px-4 py-2">
          <div className="flex items-center justify-between py-2.5">
            <span className="text-[12.5px] text-[#8f9bb3]">Destination</span>
            <span className="text-[13px] text-[#f4efe6]">Linked bank account •••• 7041</span>
          </div>
          <div className="flex items-center justify-between border-t border-[#16294a] py-2">
            <span className="text-[12.5px] text-[#8f9bb3]">Withdrawal fee</span>
            <Money minor={fee} ccy={ccy} className="text-[13px] text-[#f4efe6]" />
          </div>
          <div className="flex items-center justify-between border-t border-[#16294a] py-2">
            <span className="text-[12.5px] font-semibold text-[#f4efe6]">You receive</span>
            <Money minor={Math.max(0, amount)} ccy={ccy} className="text-[14px] font-bold text-[#3ecf8e]" />
          </div>
        </CardBox>
        {err && <p className="mt-3 rounded-lg border border-[#e05c5c]/30 bg-[#e05c5c]/10 px-3 py-2 text-[12px] text-[#e05c5c]">{err}</p>}
      </div>
      <div className="px-5 pb-6">
        <PrimaryButton onClick={submit} disabled={amount <= 0 || !acct || amount + fee > (acct?.available ?? 0)} loading={busy}>
          Review withdrawal of {fmt(amount, ccy)}
        </PrimaryButton>
      </div>
    </div>
  );
}
