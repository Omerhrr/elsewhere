"use client";

/** Send flow — §9: recipient → amount(+quote) → review → result. Honest states throughout. */
import React, { useEffect, useMemo, useRef, useState } from "react";
import { useApp } from "@/lib/app-context";
import { api, ApiError, Quote, Txn } from "@/lib/api";
import { CURRENCIES } from "@/lib/currencies";
import {
  Avatar, CardBox, Field, GhostButton, Money, PrimaryButton, ScreenHeader, SectionTitle, StatusBadge, fmt, fmtRate,
} from "../primitives";

type Step = "recipient" | "amount" | "review" | "result";

export function SendFlow() {
  const { recipients, accounts, go, back, toast, refresh } = useApp();
  const [step, setStep] = useState<Step>("recipient");
  const [query, setQuery] = useState("");
  const [recipient, setRecipient] = useState<{ id: string; name: string; detail: string; currency: string; avatar_hue: number } | null>(null);
  const [amountStr, setAmountStr] = useState("");
  const [quote, setQuote] = useState<Quote | null>(null);
  const [result, setResult] = useState<Txn | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [secLeft, setSecLeft] = useState(0);
  const idemRef = useRef<string>("");

  const filtered = recipients.filter((r) => r.name.toLowerCase().includes(query.toLowerCase()));
  const amount = Math.round(parseFloat(amountStr || "0") * 100);
  const usdAvail = accounts.find((a) => a.currency === "USD")?.available ?? 0;

  useEffect(() => {
    if (!quote) return;
    const iv = setInterval(() => {
      const left = Math.max(0, Math.ceil((quote.expires_at - Date.now()) / 1000));
      setSecLeft(left);
    }, 250);
    return () => clearInterval(iv);
  }, [quote]);

  const pickRecipient = (r: typeof recipient) => {
    if (!r) return;
    setRecipient(r);
    setStep("amount");
    setQuote(null);
    setAmountStr("");
  };

  const makePlan = async () => {
    if (!recipient || amount <= 0) return;
    setBusy(true);
    setErr("");
    try {
      const q = await api.sendPlan({ recipient_id: recipient.id, src: "USD", dst: recipient.currency, amount });
      setQuote(q);
    } catch (e) {
      setErr(e instanceof ApiError ? e.message : "Could not create a quote.");
    } finally {
      setBusy(false);
    }
  };

  const confirmSend = async () => {
    if (!quote || !recipient) return;
    if (Date.now() >= quote.expires_at) {
      toast({ title: "Quote expired", desc: "Never executed against an expired rate — get a new one.", kind: "warn" });
      setQuote(null);
      return;
    }
    setBusy(true);
    setErr("");
    try {
      if (!idemRef.current) idemRef.current = `send-${quote.id}-${Date.now()}`;
      const t = await api.send({ quote_id: quote.id, recipient_id: recipient.id }, idemRef.current);
      setResult(t);
      setStep("result");
      refresh();
    } catch (e) {
      setErr(e instanceof ApiError ? e.message : "The transfer could not be created.");
    } finally {
      setBusy(false);
    }
  };

  /* --- recipient selection §9.2 --- */
  if (step === "recipient") {
    return (
      <div className="flex h-full flex-col">
        <ScreenHeader title="Send money" onBack={back} />
        <div className="flex-1 overflow-y-auto slim-scroll px-5 pb-8">
          <p className="text-[17px] font-semibold text-[#f4efe6]">Who are you sending to?</p>
          <div className="mt-3">
            <Field label="" value={query} onChange={setQuery} placeholder="Search name, phone, email…" />
          </div>
          <div className="mt-4">
            <SectionTitle>Saved recipients</SectionTitle>
            <CardBox className="divide-y divide-[#16294a] overflow-hidden">
              {filtered.map((r) => (
                <button key={r.id} onClick={() => pickRecipient(r)} className="flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-[#16294a]/50">
                  <Avatar name={r.name} hue={r.avatar_hue} />
                  <div className="flex-1">
                    <p className="text-[13.5px] font-medium text-[#f4efe6]">{r.name} {r.verified && <span className="text-[#3ecf8e]" title="Verified">✓</span>}</p>
                    <p className="text-[11px] text-[#8f9bb3]">{r.detail}</p>
                  </div>
                  <span className="text-[#8f9bb3]">›</span>
                </button>
              ))}
              {filtered.length === 0 && <p className="px-4 py-6 text-center text-[12px] text-[#8f9bb3]">No matches. Try another name.</p>}
            </CardBox>
            <button onClick={() => go({ name: "recipients" })} className="mt-3 w-full rounded-xl border border-dashed border-[rgba(201,169,110,0.3)] py-3 text-[12.5px] font-medium text-[#e3c88f]">
              + New recipient
            </button>
          </div>
        </div>
      </div>
    );
  }

  /* --- amount + quote §9.3 --- */
  if (step === "amount" && recipient) {
    const sameCcy = recipient.currency === "USD";
    return (
      <div className="flex h-full flex-col">
        <ScreenHeader title="Send" onBack={() => setStep("recipient")} />
        <div className="flex-1 overflow-y-auto slim-scroll px-5 pb-4">
          <div className="flex items-center gap-3 rounded-xl border border-[rgba(201,169,110,0.16)] bg-[#0f2038] p-3">
            <Avatar name={recipient.name} hue={recipient.avatar_hue} />
            <div>
              <p className="text-[13.5px] font-medium text-[#f4efe6]">{recipient.name}</p>
              <p className="text-[11px] text-[#8f9bb3]">{recipient.detail}</p>
            </div>
          </div>
          <div className="mt-6 text-center">
            <p className="text-[11px] font-medium uppercase tracking-wider text-[#8f9bb3]">You send</p>
            <div className="mt-2 flex items-baseline justify-center gap-1">
              <span className="text-[22px] text-[#c9a96e]">$</span>
              <input
                inputMode="decimal"
                autoFocus
                value={amountStr}
                onChange={(e) => { setAmountStr(e.target.value.replace(/[^0-9.]/g, "")); setQuote(null); }}
                placeholder="0.00"
                className="tnum w-[190px] bg-transparent text-center text-[44px] font-bold tracking-tight text-[#f4efe6] outline-none placeholder:text-[#8f9bb3]/40"
              />
            </div>
            <p className="tnum mt-1 text-[11.5px] text-[#8f9bb3]">Available in USD: {fmt(usdAvail, "USD")}</p>
          </div>

          {quote && (
            <CardBox className="ew-fade-up mt-6 px-4 py-2">
              <div className="flex items-center justify-between py-2">
                <span className="text-[12.5px] text-[#8f9bb3]">Recipient gets</span>
                <Money minor={quote.dest_amount} ccy={quote.dst} className="text-[17px] font-bold text-[#3ecf8e]" />
              </div>
              {!sameCcy && (
                <div className="flex items-center justify-between border-t border-[#16294a] py-2">
                  <span className="text-[12.5px] text-[#8f9bb3]">Rate (incl. 0.45% FX)</span>
                  <span className="tnum text-[13px] text-[#f4efe6]">1 USD = {fmtRate(quote.rate)} {quote.dst}</span>
                </div>
              )}
              <div className="flex items-center justify-between border-t border-[#16294a] py-2">
                <span className="text-[12.5px] text-[#8f9bb3]">Transfer fee</span>
                <Money minor={quote.fee} ccy="USD" className="text-[13px] text-[#f4efe6]" />
              </div>
              <div className="flex items-center justify-between border-t border-[#16294a] py-2">
                <span className="text-[12.5px] text-[#8f9bb3]">Quote expires in</span>
                <span className={`tnum text-[13px] font-semibold ${secLeft <= 10 ? "text-[#e05c5c]" : "text-[#d9a441]"}`}>{secLeft}s</span>
              </div>
            </CardBox>
          )}
          {err && <p className="mt-3 rounded-lg border border-[#e05c5c]/30 bg-[#e05c5c]/10 px-3 py-2 text-[12px] text-[#e05c5c]">{err}</p>}
        </div>
        <div className="px-5 pb-6">
          {!quote ? (
            <PrimaryButton onClick={makePlan} disabled={amount <= 0} loading={busy}>Get quote</PrimaryButton>
          ) : Date.now() >= quote.expires_at ? (
            <div className="space-y-2">
              <p className="rounded-xl border border-[#d9a441]/30 bg-[#d9a441]/10 px-4 py-3 text-center text-[12.5px] text-[#d9a441]">This quote has expired.</p>
              <PrimaryButton onClick={makePlan} loading={busy}>Get new rate</PrimaryButton>
            </div>
          ) : (
            <PrimaryButton onClick={() => { setErr(""); setStep("review"); }}>Review transfer</PrimaryButton>
          )}
        </div>
      </div>
    );
  }

  /* --- review §9.4/§92 --- */
  if (step === "review" && quote && recipient) {
    return (
      <div className="flex h-full flex-col">
        <ScreenHeader title="Review transfer" onBack={() => setStep("amount")} />
        <div className="flex-1 overflow-y-auto slim-scroll px-5">
          <CardBox className="px-4 py-2">
            <Row label="You send" value={fmt(quote.source_amount, "USD")} />
            <Row label="Recipient" value={recipient.name} />
            <Row label="Destination" value={recipient.detail} />
            {quote.src !== quote.dst && <Row label="Exchange rate" value={`1 USD = ${fmtRate(quote.rate)} ${quote.dst}`} />}
            <Row label="Fee" value={fmt(quote.fee, "USD")} />
            <div className="border-t border-[#16294a]">
              <Row label="Recipient receives" value={fmt(quote.dest_amount, quote.dst)} bold accent />
            </div>
          </CardBox>
          <p className="mt-3 px-1 text-[11px] leading-relaxed text-[#8f9bb3]">
            Fees are shown before you confirm — no hidden charges. If the payment partner can't complete the
            transfer, your available balance is restored automatically.
          </p>
          {err && <p className="mt-3 rounded-lg border border-[#e05c5c]/30 bg-[#e05c5c]/10 px-3 py-2 text-[12px] text-[#e05c5c]">{err}</p>}
        </div>
        <div className="px-5 pb-6 pt-3">
          <PrimaryButton onClick={confirmSend} loading={busy} disabled={busy || Date.now() >= quote.expires_at}>
            {Date.now() >= quote.expires_at ? "Quote expired — go back" : `Confirm transfer of ${fmt(quote.source_amount, "USD")}`}
          </PrimaryButton>
        </div>
      </div>
    );
  }

  /* --- result §9.6: success / pending / unknown / failed --- */
  if (result) {
    const s = result.status;
    const title = s === "completed" ? "Sent" : s === "unknown" ? "Transfer status is being confirmed" : s === "failed" ? "Transfer failed" : "Transfer processing";
    const body =
      s === "completed" ? "The money is on its way." :
      s === "pending" ? "Your money is safe. We're waiting for confirmation from the payment partner." :
      s === "unknown" ? "We don't yet have final confirmation from the payment rail. Your transaction remains protected while we reconcile it. Do not retry." :
      s === "failed" ? result.failure_reason ?? "The transfer could not be completed." : "…";
    return (
      <div className="flex h-full flex-col">
        <div className={`flex flex-1 flex-col items-center justify-center px-8 text-center ${s === "failed" ? "" : ""}`}>
          <div className={`flex h-20 w-20 items-center justify-center rounded-full text-[34px] ${
            s === "completed" ? "bg-[#3ecf8e]/15 text-[#3ecf8e]" :
            s === "failed" ? "bg-[#e05c5c]/15 text-[#e05c5c]" :
            s === "unknown" ? "bg-[#8f9bb3]/15 text-[#8f9bb3]" : "bg-[#d9a441]/15 text-[#d9a441] ew-pulse"
          }`} aria-hidden>
            {s === "completed" ? "✓" : s === "failed" ? "!" : s === "unknown" ? "?" : "●"}
          </div>
          <h2 className="mt-5 text-[20px] font-bold text-[#f4efe6]">{title}</h2>
          <Money minor={result.amount} ccy={result.currency} className="mt-2 block text-[26px] font-bold text-[#c9a96e]" />
          <p className="mt-2 text-[12px] text-[#8f9bb3]">{recipient?.name} · {recipient?.detail}</p>
          <p className="mt-4 max-w-[280px] text-[12.5px] leading-relaxed text-[#8f9bb3]">{body}</p>
          <div className="mt-4"><StatusBadge status={s} /></div>
          {(s === "processing" || s === "pending" || s === "unknown") && (
            <p className="mt-3 text-[10.5px] text-[#8f9bb3]/70">This screen updates automatically — the server is authoritative.</p>
          )}
        </div>
        <div className="space-y-2 px-5 pb-6">
          <PrimaryButton onClick={() => { go({ name: "txn", id: result.id }); }}>View transaction details</PrimaryButton>
          <GhostButton className="w-full" onClick={() => { reset(); }}>Done</GhostButton>
        </div>
      </div>
    );
  }
  return null;

  function reset() {
    setStep("recipient");
    setRecipient(null);
    setQuote(null);
    setResult(null);
    setAmountStr("");
    idemRef.current = "";
    back();
  }
}

function Row({ label, value, bold, accent }: { label: string; value: string; bold?: boolean; accent?: boolean }) {
  return (
    <div className="flex items-center justify-between py-2.5">
      <span className="text-[12.5px] text-[#8f9bb3]">{label}</span>
      <span className={`tnum text-[13.5px] ${bold ? "font-bold" : "font-medium"} ${accent ? "text-[#3ecf8e]" : "text-[#f4efe6]"}`}>{value}</span>
    </div>
  );
}
