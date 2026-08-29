"use client";

/** Cards — §21–31: home, virtual/physical creation, detail with freeze/controls/holds/refunds/replace */
import React, { useState } from "react";
import { useApp } from "@/lib/app-context";
import { api, Card } from "@/lib/api";
import { CardBox, EmptyState, Field, Money, PrimaryButton, ScreenHeader, SectionTitle, StatusBadge, fmt } from "../primitives";
import { TxnRow } from "./Home";

const STATUS_LABEL: Record<string, string> = {
  ordered: "Ordered", prepared: "Prepared", shipped: "Shipped",
  out_for_delivery: "Out for delivery", delivered: "Delivered — activate", active: "Active",
  frozen: "Frozen", terminated: "Terminated",
};

function CardVisual({ card, revealed }: { card: Card; revealed?: boolean }) {
  return (
    <div className="relative overflow-hidden rounded-2xl border border-[rgba(201,169,110,0.35)] bg-gradient-to-br from-[#16294a] via-[#0f2038] to-[#0a1628] p-5">
      <div className="pointer-events-none absolute -right-10 -top-14 h-44 w-44 rounded-full bg-[#c9a96e]/10 blur-2xl" />
      <div className="flex items-start justify-between">
        <span className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#c9a96e]">Elsewhere</span>
        <span className="text-[10px] text-[#8f9bb3]">{card.kind === "virtual" ? "VIRTUAL" : "PHYSICAL"}</span>
      </div>
      <div className="mt-6 flex items-center gap-3">
        <div className="h-7 w-10 rounded-md bg-gradient-to-br from-[#e3c88f] to-[#c9a96e] opacity-90" />
      </div>
      <p className="tnum mt-4 text-[18px] font-semibold tracking-[0.14em] text-[#f4efe6]">
        {revealed ? `4311 8842 •••• ${card.last4}` : `•••• •••• •••• ${card.last4}`}
      </p>
      <div className="mt-3 flex items-end justify-between">
        <div className="text-[10px] leading-relaxed text-[#8f9bb3]">
          <p>{card.label.toUpperCase()}</p>
          <p>EXP {card.expiry}{revealed && ` · CVV ${card.cvv}`}</p>
        </div>
        {card.frozen && <span className="rounded-full border border-[#8f9bb3]/40 px-2.5 py-1 text-[9.5px] font-semibold text-[#8f9bb3]">❄ FROZEN</span>}
      </div>
    </div>
  );
}

export function CardsScreen() {
  const { cards, go, setTab } = useApp();
  return (
    <div className="h-full overflow-y-auto slim-scroll pb-24">
      <div className="px-5 pt-6">
        <h1 className="text-[22px] font-bold tracking-tight text-[#f4efe6]">Cards</h1>
        <p className="mt-1 text-[12px] text-[#8f9bb3]">Spend straight from your balances, with real controls.</p>
      </div>
      <div className="mt-5 space-y-4 px-5">
        {cards.length === 0 && (
          <EmptyState icon="💳" title="No cards yet" body="Create a virtual card instantly, or order a physical one to your door." />
        )}
        {cards.map((c) => (
          <CardBox key={c.id} onClick={() => go({ name: "card", id: c.id })} className="p-4">
            <CardVisual card={c} />
            <div className="mt-3 flex items-center justify-between px-1">
              <StatusBadge status={c.status === "active" && !c.frozen ? "completed" : c.status === "frozen" || c.frozen ? "unknown" : "pending"} small />
              <span className="text-[11.5px] text-[#8f9bb3]">{STATUS_LABEL[c.status] ?? c.status}</span>
            </div>
          </CardBox>
        ))}
        <div className="grid grid-cols-2 gap-2 pt-1">
          <button onClick={() => go({ name: "card-new", kind: "virtual" })} className="rounded-xl border border-[rgba(201,169,110,0.25)] bg-[#0f2038] py-3.5 text-[12.5px] font-semibold text-[#e3c88f]">
            + Virtual card
          </button>
          <button onClick={() => go({ name: "card-new", kind: "physical" })} className="rounded-xl border border-[rgba(201,169,110,0.25)] bg-[#0f2038] py-3.5 text-[12.5px] font-semibold text-[#e3c88f]">
            Get physical card
          </button>
        </div>
      </div>
    </div>
  );
}

export function CardNewScreen({ kind, onBack }: { kind: "virtual" | "physical"; onBack: () => void }) {
  const { refresh, back, toast, go } = useApp();
  const [label, setLabel] = useState(kind === "physical" ? "Elsewhere Card" : "Virtual card");
  const [confirmed, setConfirmed] = useState(false);
  const [busy, setBusy] = useState(false);

  const create = async () => {
    setBusy(true);
    try {
      const c = kind === "virtual" ? await api.virtualCard() : await api.physicalCard(label);
      toast({
        title: kind === "virtual" ? "Virtual card created" : "Physical card ordered",
        desc: kind === "virtual" ? `•••• ${c.last4} is ready to spend.` : "Track delivery from the card screen.",
        kind: "ok",
      });
      refresh();
      go({ name: "card", id: c.id });
    } catch { /* ignore */ }
    setBusy(false);
  };

  return (
    <div className="flex h-full flex-col">
      <ScreenHeader title={kind === "virtual" ? "Create virtual card" : "Order physical card"} onBack={onBack} />
      <div className="flex-1 overflow-y-auto slim-scroll px-5 pb-4">
        {kind === "physical" && (
          <div className="mb-4">
            <Field label="Card label" value={label} onChange={setLabel} placeholder="Elsewhere Card" />
          </div>
        )}
        <CardBox className="p-4">
          <CardVisual card={{ id: "preview", label, kind, last4: "••••", expiry: "09/29", cvv: "•••", status: "active", currency: "USD", frozen: false, wallet_added: false, created_at: 0, controls: { online: true, atm: true, contactless: true, international: true, monthly_limit: 0 } }} />
          <div className="mt-4 space-y-2 text-[12px] leading-relaxed text-[#8f9bb3]">
            {kind === "virtual" ? (
              <>
                <p>✓ Ready instantly · perfect for online subscriptions</p>
                <p>✓ Freeze any time · details revealed only after authentication</p>
                <p>✓ Debts your USD balance at authorization</p>
              </>
            ) : (
              <>
                <p>✓ Delivered in ~5 business days · tracking included</p>
                <p>✓ Works at terminals & ATMs · tap-to-pay</p>
                <p>✓ Must be activated on arrival</p>
              </>
            )}
          </div>
        </CardBox>
        <label className="mt-4 flex cursor-pointer items-start gap-3 rounded-xl border border-[rgba(201,169,110,0.16)] bg-[#0f2038] p-3.5">
          <input type="checkbox" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} className="mt-0.5 h-4 w-4 accent-[#c9a96e]" />
          <span className="text-[12px] leading-relaxed text-[#8f9bb3]">
            I understand this card spends from my balances and that I'm responsible for keeping details safe.
          </span>
        </label>
      </div>
      <div className="px-5 pb-6">
        <PrimaryButton onClick={create} disabled={!confirmed} loading={busy}>
          {kind === "virtual" ? "Create card" : "Order card"}
        </PrimaryButton>
      </div>
    </div>
  );
}

export function CardDetailScreen({ id, onBack }: { id: string; onBack: () => void }) {
  const { cards, txns, back, toast, refresh } = useApp();
  const card = cards.find((c) => c.id === id);
  const [revealed, setRevealed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [replacing, setReplacing] = useState(false);

  if (!card) {
    return (
      <div className="h-full">
        <ScreenHeader title="Card" onBack={onBack} />
        <EmptyState icon="⌛" title="Loading…" body="Fetching card details." />
      </div>
    );
  }

  const cardTxns = txns.filter((t) => t.card_id === card.id);
  const isActive = card.status === "active" && !card.frozen;
  const needsActivation = card.status === "delivered";

  const call = async (fn: () => Promise<unknown>, msg: string) => {
    setBusy(true);
    try { await fn(); toast({ title: msg, kind: "ok" }); refresh(); }
    catch { /* ignore */ }
    setBusy(false);
  };

  return (
    <div className="h-full overflow-y-auto slim-scroll pb-24">
      <ScreenHeader title={card.label} onBack={back} />
      <div className="px-5">
        <CardVisual card={card} revealed={revealed} />
        <div className="mt-3 flex gap-2">
          <button onClick={() => setRevealed(!revealed)} className="flex-1 rounded-xl border border-[rgba(201,169,110,0.25)] py-2.5 text-[12px] font-semibold text-[#e3c88f]">
            {revealed ? "Hide details" : "Reveal details"}
          </button>
          <button
            disabled={busy || card.status === "terminated" || needsActivation}
            onClick={() => call(() => card.frozen ? api.unfreezeCard(card.id) : api.freezeCard(card.id), card.frozen ? "Card unfrozen" : "Card frozen")}
            className="flex-1 rounded-xl border border-[#8f9bb3]/30 bg-[#0f2038] py-2.5 text-[12px] font-semibold text-[#f4efe6] disabled:opacity-40"
          >
            {card.frozen ? "Unfreeze" : "❄ Freeze"}
          </button>
        </div>
        {needsActivation && (
          <PrimaryButton onClick={() => call(() => api.activateCard(card.id), "Card activated")} loading={busy}>Activate card</PrimaryButton>
        )}

        {/* shipment tracking §23 */}
        {card.shipping && (
          <CardBox className="mt-4 p-4">
            <p className="text-[12.5px] font-semibold text-[#f4efe6]">Delivery — {card.shipping.courier}</p>
            <div className="mt-3 flex gap-1">
              {card.shipping.steps.filter((s) => s.label !== "Activated").map((s, i) => (
                <div key={i} className="flex-1">
                  <div className={`h-1.5 rounded-full ${s.state === "done" ? "bg-[#3ecf8e]" : "bg-[#16294a]"}`} />
                  <p className={`mt-1.5 text-[8.5px] leading-tight ${s.state === "done" ? "text-[#3ecf8e]" : "text-[#8f9bb3]"}`}>{s.label}</p>
                </div>
              ))}
            </div>
          </CardBox>
        )}

        {/* controls §25 */}
        {isActive && (
          <CardBox className="mt-4 divide-y divide-[#16294a] overflow-hidden">
            <p className="px-4 pt-3 text-[11px] font-semibold uppercase tracking-wider text-[#8f9bb3]">Card controls</p>
            {([
              ["online", "Online payments"],
              ["contactless", "Contactless"],
              ["atm", "ATM withdrawals"],
              ["international", "International payments"],
            ] as const).map(([key, label]) => (
              <div key={key} className="flex items-center justify-between px-4 py-3">
                <span className="text-[13px] text-[#f4efe6]">{label}</span>
                <button
                  onClick={() => call(() => api.patchControl(card.id, key, !card.controls[key]), `${label} ${card.controls[key] ? "off" : "on"}`)}
                  className={`flex h-5.5 w-10 items-center rounded-full p-0.5 transition-colors ${card.controls[key] ? "justify-end bg-[#c9a96e]" : "justify-start bg-[#16294a]"}`}
                  aria-label={`${label} ${card.controls[key] ? "on" : "off"}`}
                >
                  <span className="h-4.5 w-4.5 rounded-full bg-[#0a1628] shadow" style={{ width: 18, height: 18 }} />
                </button>
              </div>
            ))}
          </CardBox>
        )}

        {/* wallet §31 */}
        {isActive && !card.wallet_added && (
          <button onClick={() => call(() => api.wallet(card.id), "Added to Apple Pay")} className="mt-3 w-full rounded-xl border border-[rgba(201,169,110,0.25)] py-3 text-[12.5px] font-semibold text-[#e3c88f]">
             Add to Apple Pay (tokenized)
          </button>
        )}

        {/* demo scenarios §27–29 */}
        {isActive && (
          <CardBox className="mt-4 p-4">
            <p className="text-[12px] font-semibold text-[#f4efe6]">Simulate live card activity (demo)</p>
            <p className="mt-1 text-[11px] leading-relaxed text-[#8f9bb3]">
              Watch a real authorization land on this card — hold on balance, capture, settle — exactly like
              the card network would send it.
            </p>
            <div className="mt-3 grid grid-cols-2 gap-2">
              <button onClick={() => call(() => api.purchaseSim(card.id), "Purchase authorized")} className="rounded-lg border border-[#3ecf8e]/30 bg-[#3ecf8e]/10 py-2.5 text-[11.5px] font-semibold text-[#3ecf8e]">
                Random purchase
              </button>
              <button onClick={() => call(() => api.holdSim(card.id), "$300 hold placed")} className="rounded-lg border border-[#d9a441]/30 bg-[#d9a441]/10 py-2.5 text-[11.5px] font-semibold text-[#d9a441]">
                Hotel hold $300
              </button>
            </div>
            <p className="mt-2 text-[10px] text-[#8f9bb3]/70">Hotel hold: $300 held → final capture $260 → $40 released to Available (§28).</p>
          </CardBox>
        )}

        {card.status !== "terminated" && (
          <div className="mt-4 space-y-2">
            <button onClick={() => setReplacing(!replacing)} className="w-full rounded-xl border border-[#e05c5c]/30 py-3 text-[12.5px] font-semibold text-[#e05c5c]">
              Replace card
            </button>
            {replacing && (
              <CardBox className="ew-fade-up grid grid-cols-2 gap-2 p-3">
                {(["lost", "stolen", "damaged", "compromised"] as const).map((r) => (
                  <button key={r} onClick={() => call(() => api.replaceCard(card.id, r), "Replacement ordered")} className="rounded-lg border border-[#e05c5c]/30 py-2 text-[11.5px] font-medium capitalize text-[#e05c5c]">
                    {r}
                  </button>
                ))}
              </CardBox>
            )}
          </div>
        )}

        <div className="mt-6">
          <SectionTitle>Card transactions</SectionTitle>
          <CardBox className="divide-y divide-[#16294a] overflow-hidden">
            {cardTxns.length === 0 ? (
              <EmptyState icon="▣" title="No spending yet" body="Purchases, holds and refunds on this card appear here." />
            ) : (
              cardTxns.slice(0, 8).map((t) => <TxnRow key={t.id} t={t} />)
            )}
          </CardBox>
        </div>
      </div>
    </div>
  );
}
