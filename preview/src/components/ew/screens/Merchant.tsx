"use client";

/** Merchant — §32–35: QR pay + payment links, cross-currency funding (§35) */
import React, { useEffect, useState } from "react";
import { useApp } from "@/lib/app-context";
import { api, Merchant, PayLink, Txn } from "@/lib/api";
import { CURRENCIES } from "@/lib/currencies";
import { CardBox, Money, PrimaryButton, ScreenHeader, SectionTitle, StatusBadge, fmt, fmtRate } from "../primitives";

export function MerchantScreen() {
  const { accounts, back, toast, refresh, go } = useApp();
  const [tab, setTab] = useState<"qr" | "links">("qr");
  const [merchants, setMerchants] = useState<Merchant[]>([]);
  const [links, setLinks] = useState<PayLink[]>([]);
  const [selected, setSelected] = useState<Merchant | null>(null);
  const [selectedLink, setSelectedLink] = useState<PayLink | null>(null);
  const [amountStr, setAmountStr] = useState("");
  const [funding, setFunding] = useState("USD");
  const [result, setResult] = useState<Txn | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  useEffect(() => {
    api.qrMerchants().then((r) => setMerchants(r.merchants)).catch(() => {});
    api.links().then((r) => setLinks(r.links)).catch(() => {});
  }, []);

  const activeAccounts = accounts.filter((a) => a.status === "active");
  const merchantCcy = selected?.currency ?? selectedLink?.currency ?? "NGN";
  const amount = selected ? Math.round(parseFloat(amountStr || "0") * 100) : (selectedLink?.amount ?? 0);

  const needIn = (ccy: string): number => {
    if (ccy === merchantCcy) return amount;
    const r = { USD: { NGN: 1546.2, EUR: 0.9214 }, EUR: { NGN: 1678.5, USD: 1.0854 }, NGN: { USD: 0.000647, EUR: 0.000596 } }[ccy]?.[merchantCcy as "NGN" | "EUR" | "USD"];
    return r ? Math.round(amount * r) : amount;
  };

  const pay = async () => {
    setBusy(true); setErr("");
    try {
      const t = selected
        ? await api.qrPay({ merchant_index: selected.index, amount, funding_currency: funding })
        : await api.linkPay({ link_index: selectedLink!.index, funding_currency: funding });
      setResult(t);
      toast({ title: "Payment submitted", desc: "Watch it settle in real time.", kind: "ok" });
      refresh();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Payment failed.");
    } finally { setBusy(false); }
  };

  if (result) {
    return (
      <div className="flex h-full flex-col">
        <div className="flex flex-1 flex-col items-center justify-center px-8 text-center">
          <div className={`flex h-20 w-20 items-center justify-center rounded-full text-[34px] ${result.status === "completed" ? "bg-[#3ecf8e]/15 text-[#3ecf8e]" : "bg-[#d9a441]/15 text-[#d9a441] ew-pulse"}`} aria-hidden>
            {result.status === "completed" ? "✓" : "●"}
          </div>
          <h2 className="mt-5 text-[20px] font-bold text-[#f4efe6]">{result.status === "completed" ? "Paid" : "Processing payment"}</h2>
          <Money minor={result.amount} ccy={result.currency} className="mt-2 block text-[26px] font-bold text-[#c9a96e]" />
          <p className="mt-1 text-[12.5px] text-[#8f9bb3]">{result.counterparty}</p>
          {result.fx && (
            <p className="tnum mt-3 text-[11.5px] text-[#8f9bb3]">
              Funded from {result.fx.from_currency} {fmt(result.fx.source_amount, result.fx.from_currency)} @ {fmtRate(result.fx.rate)}
            </p>
          )}
          <div className="mt-4"><StatusBadge status={result.status} /></div>
        </div>
        <div className="space-y-2 px-5 pb-6">
          <PrimaryButton onClick={() => go({ name: "txn", id: result.id })}>View details</PrimaryButton>
          <button onClick={back} className="w-full rounded-xl border border-[rgba(201,169,110,0.25)] py-3 text-[13px] font-medium text-[#e3c88f]">Done</button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-full flex-col">
      <ScreenHeader title="Pay" onBack={back} />
      <div className="flex-1 overflow-y-auto slim-scroll px-5 pb-6">
        <div className="grid grid-cols-2 gap-1 rounded-xl bg-[#0b1830] p-1">
          {(["qr", "links"] as const).map((t) => (
            <button key={t} onClick={() => { setTab(t); setSelected(null); setSelectedLink(null); }} className={`h-9 rounded-lg text-[12.5px] font-semibold transition-colors ${tab === t ? "bg-[#c9a96e] text-[#0a1628]" : "text-[#8f9bb3]"}`}>
              {t === "qr" ? "Scan QR" : "Payment links"}
            </button>
          ))}
        </div>

        {tab === "qr" && !selected && (
          <div className="ew-fade-up mt-4">
            <CardBox className="flex flex-col items-center gap-2 p-6">
              <div className="flex h-32 w-32 items-center justify-center rounded-xl border border-[rgba(201,169,110,0.3)] bg-[#f4efe6] p-2">
                <div className="grid grid-cols-7 gap-0.5" aria-hidden>
                  {Array.from({ length: 49 }).map((_, i) => (
                    <div key={i} className={`h-3 w-3 rounded-[1px] ${(i * 7 + (i % 5) * 3) % 3 === 0 ? "bg-[#0a1628]" : "bg-transparent"}`} />
                  ))}
                </div>
              </div>
              <p className="mt-1 text-[12.5px] font-medium text-[#f4efe6]">Point the camera at a merchant QR</p>
              <p className="text-[11px] text-[#8f9bb3]">In this prototype, pick a nearby merchant to simulate a scan:</p>
            </CardBox>
            <div className="mt-3">
              <SectionTitle>Nearby merchants</SectionTitle>
              <div className="space-y-2">
                {merchants.map((m) => (
                  <button key={m.index} onClick={() => { setSelected(m); setAmountStr((m.preset_amount / 100).toString()); setFunding(m.currency === "NGN" ? "NGN" : m.currency); }} className="flex w-full items-center gap-3 rounded-xl border border-[rgba(201,169,110,0.16)] bg-[#0f2038] p-3.5 text-left">
                    <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-[#16294a] text-[15px]" aria-hidden>▣</span>
                    <div className="flex-1">
                      <p className="text-[13.5px] font-medium text-[#f4efe6]">{m.name}</p>
                      <p className="text-[11px] text-[#8f9bb3]">QR ready · {m.currency}</p>
                    </div>
                    {m.preset_amount > 0 && <Money minor={m.preset_amount} ccy={m.currency} className="text-[12.5px] font-semibold text-[#e3c88f]" />}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {tab === "links" && !selectedLink && (
          <div className="ew-fade-up mt-4">
            <SectionTitle>Open Elsewhere-compatible links</SectionTitle>
            <div className="space-y-2">
              {links.map((l) => (
                <button key={l.index} onClick={() => { setSelectedLink(l); setFunding(l.currency); }} className="flex w-full items-center gap-3 rounded-xl border border-[rgba(201,169,110,0.16)] bg-[#0f2038] p-3.5 text-left">
                  <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-[#16294a] text-[15px]" aria-hidden>🔗</span>
                  <div className="flex-1">
                    <p className="text-[13.5px] font-medium text-[#f4efe6]">{l.name}</p>
                    <p className="text-[11px] text-[#8f9bb3]">elsewhere.link/p/…</p>
                  </div>
                  <Money minor={l.amount} ccy={l.currency} className="text-[12.5px] font-semibold text-[#e3c88f]" />
                </button>
              ))}
            </div>
          </div>
        )}

        {(selected || selectedLink) && (
          <div className="ew-fade-up mt-4">
            <CardBox className="p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-[14px] font-semibold text-[#f4efe6]">{selected?.name ?? selectedLink?.name}</p>
                  <p className="text-[11px] text-[#8f9bb3]">{selected ? "Merchant · QR" : "Payment link"}</p>
                </div>
                <button onClick={() => { setSelected(null); setSelectedLink(null); }} className="text-[12px] text-[#8f9bb3]">Cancel</button>
              </div>
              {selected && (
                <div className="mt-4">
                  <span className="mb-1.5 block text-[11px] font-medium uppercase tracking-wider text-[#8f9bb3]">Amount ({merchantCcy})</span>
                  <div className="flex items-baseline gap-1">
                    <span className="text-[18px] text-[#c9a96e]">{CURRENCIES[merchantCcy]?.symbol}</span>
                    <input inputMode="decimal" value={amountStr} onChange={(e) => setAmountStr(e.target.value.replace(/[^0-9.]/g, ""))} className="tnum w-[140px] bg-transparent text-[30px] font-bold text-[#f4efe6] outline-none" />
                  </div>
                </div>
              )}
              <div className="mt-4">
                <span className="mb-1.5 block text-[11px] font-medium uppercase tracking-wider text-[#8f9bb3]">Funding source (§35)</span>
                <div className="flex gap-1.5">
                  {activeAccounts.map((a) => (
                    <button key={a.id} onClick={() => setFunding(a.currency)} className={`h-11 flex-1 rounded-xl border text-[12px] font-semibold ${funding === a.currency ? "border-[#c9a96e] bg-[#c9a96e]/10 text-[#e3c88f]" : "border-[rgba(201,169,110,0.16)] text-[#8f9bb3]"}`}>
                      {a.currency}
                      <span className="tnum block text-[9.5px] font-normal opacity-70">{fmt(a.available, a.currency, { grouped: false })}</span>
                    </button>
                  ))}
                </div>
                {funding !== merchantCcy && amount > 0 && (
                  <p className="tnum mt-2 text-[11px] text-[#8f9bb3]">
                    Converts {fmt(needIn(funding), funding)} {funding} → {fmt(amount, merchantCcy)} {merchantCcy} · 0.8% card FX
                  </p>
                )}
              </div>
            </CardBox>
            {err && <p className="mt-3 rounded-lg border border-[#e05c5c]/30 bg-[#e05c5c]/10 px-3 py-2 text-[12px] text-[#e05c5c]">{err}</p>}
            <div className="mt-4">
              <PrimaryButton onClick={pay} disabled={amount <= 0} loading={busy}>
                Confirm payment of {fmt(amount, merchantCcy)}
              </PrimaryButton>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
