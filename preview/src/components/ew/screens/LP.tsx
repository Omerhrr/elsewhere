"use client";

/** LP product — §48–59: entry, onboarding, pools, deposit, position, withdrawal */
import React, { useState } from "react";
import { useApp } from "@/lib/app-context";
import { api, Pool } from "@/lib/api";
import { LP_LEARN_STEPS } from "@/lib/demo-constants";
import {
  CardBox, EmptyState, Money, PrimaryButton, ScreenHeader, SectionTitle, fmt, fmtRate, timeAgo,
} from "../primitives";

export function LPEntryScreen() {
  const { me, go, back, lpPositions } = useApp();
  const onboarded = me?.profile.lp_onboarded ?? false;

  return (
    <div className="h-full overflow-y-auto slim-scroll pb-24">
      <ScreenHeader title="Liquidity" onBack={back} />
      <div className="px-5">
        <div className="rounded-2xl border border-[rgba(201,169,110,0.3)] bg-gradient-to-b from-[#16294a] to-[#0f2038] p-5 text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#c9a96e]/15 text-2xl text-[#e3c88f]" aria-hidden>◆</div>
          <h2 className="mt-3 text-[18px] font-bold text-[#f4efe6]">Become a Liquidity Provider</h2>
          <p className="mx-auto mt-2 max-w-[280px] text-[12px] leading-relaxed text-[#8f9bb3]">
            Your capital joins currency pools that power instant transfers and conversions across Elsewhere.
            You earn from real corridor usage — indicative yields, never guaranteed ones.
          </p>
        </div>

        <div className="mt-5">
          <SectionTitle>Why it matters</SectionTitle>
          <div className="space-y-2">
            {LP_LEARN_STEPS.slice(0, 2).map((s) => (
              <CardBox key={s.title} className="p-4">
                <p className="text-[13px] font-semibold text-[#f4efe6]">{s.title}</p>
                <p className="mt-1 text-[11.5px] leading-relaxed text-[#8f9bb3]">{s.body}</p>
              </CardBox>
            ))}
          </div>
        </div>

        <div className="mt-5">
          <PrimaryButton onClick={() => go({ name: onboarded ? "lp-pools" : "lp-onboarding" })}>
            {onboarded ? (lpPositions.length > 0 ? "View your positions" : "Choose a pool") : "Get started — 4 steps"}
          </PrimaryButton>
        </div>

        {onboarded && lpPositions.length > 0 && (
          <div className="mt-4">
            <SectionTitle>Your positions</SectionTitle>
            <div className="space-y-2">
              {lpPositions.map((p) => <PositionRow key={p.id} positionId={p.id} />)}
            </div>
          </div>
        )}

        <p className="mt-5 px-1 text-[10.5px] leading-relaxed text-[#8f9bb3]/80">
          LP capital is separate from your ordinary balances (§88.15). Full risk disclosures are shown during
          onboarding and in Legal.
        </p>
      </div>
    </div>
  );
}

function PositionRow({ positionId }: { positionId: string }) {
  const { lpPositions, pools, go } = useApp();
  const p = lpPositions.find((x) => x.id === positionId);
  const pool = pools.find((x) => x.id === p?.pool_id);
  if (!p) return null;
  const current = p.principal + p.earned + p.unrealized;
  return (
    <CardBox onClick={() => go({ name: "lp-position", positionId: p.id })} className="flex items-center gap-3 p-4">
      <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#16294a] text-[16px] text-[#e3c88f]" aria-hidden>◆</span>
      <div className="flex-1">
        <p className="text-[13.5px] font-semibold text-[#f4efe6]">{pool?.name ?? p.currency} Liquidity</p>
        <p className="text-[11px] text-[#8f9bb3]">Principal {fmt(p.principal, p.currency)} · earned {fmt(p.earned + p.unrealized, p.currency)}</p>
      </div>
      <div className="text-right">
        <Money minor={current} ccy={p.currency} className="block text-[14px] font-bold text-[#3ecf8e]" />
        <p className="text-[10px] text-[#8f9bb3]">current value</p>
      </div>
    </CardBox>
  );
}

export function LPOnboardingScreen() {
  const { go, back, refresh, toast } = useApp();
  const [step, setStep] = useState(0);
  const [eligibility, setEligibility] = useState(false);
  const [risk, setRisk] = useState(false);
  const [terms, setTerms] = useState(false);

  const total = LP_LEARN_STEPS.length + 3; // learn steps + eligibility + risk + terms
  const pct = Math.round(((step + 1) / total) * 100);

  const finish = async () => {
    try {
      await api.lpOnboarding();
      toast({ title: "LP access enabled", desc: "Choose a pool to provide liquidity.", kind: "ok" });
      refresh();
      go({ name: "lp-pools" });
    } catch { /* ignore */ }
  };

  return (
    <div className="flex h-full flex-col">
      <ScreenHeader title={`LP onboarding · ${step + 1}/${total}`} onBack={step === 0 ? back : () => setStep(step - 1)} />
      <div className="px-5">
        <div className="h-1 rounded-full bg-[#16294a]">
          <div className="h-1 rounded-full bg-[#c9a96e] transition-all" style={{ width: `${pct}%` }} />
        </div>
      </div>
      <div className="flex-1 overflow-y-auto slim-scroll px-5 pb-4 pt-5">
        {step < LP_LEARN_STEPS.length ? (
          <div className="ew-fade-up">
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#c9a96e]">Learn</p>
            <h2 className="mt-2 text-[20px] font-bold leading-snug text-[#f4efe6]">{LP_LEARN_STEPS[step].title}</h2>
            <p className="mt-3 text-[13px] leading-relaxed text-[#8f9bb3]">{LP_LEARN_STEPS[step].body}</p>
          </div>
        ) : step === LP_LEARN_STEPS.length ? (
          <div className="ew-fade-up">
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#c9a96e]">Eligibility</p>
            <h2 className="mt-2 text-[20px] font-bold text-[#f4efe6]">Confirm you're eligible</h2>
            <div className="mt-4 space-y-2 text-[12.5px] leading-relaxed text-[#8f9bb3]">
              <p>✓ Identity verified (tier 2)</p>
              <p>✓ Residing in a supported country</p>
              <p>✓ Funding from your own Elsewhere balances</p>
            </div>
            <label className="mt-5 flex cursor-pointer items-start gap-3 rounded-xl border border-[rgba(201,169,110,0.16)] bg-[#0f2038] p-3.5">
              <input type="checkbox" checked={eligibility} onChange={(e) => setEligibility(e.target.checked)} className="mt-0.5 h-4 w-4 accent-[#c9a96e]" />
              <span className="text-[12px] leading-relaxed text-[#8f9bb3]">All of the above are true for me.</span>
            </label>
          </div>
        ) : step === LP_LEARN_STEPS.length + 1 ? (
          <div className="ew-fade-up">
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#c9a96e]">Risk disclosures</p>
            <h2 className="mt-2 text-[20px] font-bold text-[#f4efe6]">Understand the risks</h2>
            <div className="mt-3 space-y-2.5 text-[12px] leading-relaxed text-[#8f9bb3]">
              <p>• <span className="text-[#f4efe6]">Utilization risk</span> — during high demand, withdrawals queue until liquidity frees up.</p>
              <p>• <span className="text-[#f4efe6]">Market & FX exposure</span> — pools serve specific currency corridors; economics move with usage.</p>
              <p>• <span className="text-[#f4efe6]">Counterparty & partner exposure</span> — settlement depends on partner rails.</p>
              <p>• <span className="text-[#f4efe6]">Potential loss</span> — pool-level shortfalls can reduce capital. Indicative yields are historical, not guaranteed.</p>
            </div>
            <label className="mt-5 flex cursor-pointer items-start gap-3 rounded-xl border border-[rgba(201,169,110,0.16)] bg-[#0f2038] p-3.5">
              <input type="checkbox" checked={risk} onChange={(e) => setRisk(e.target.checked)} className="mt-0.5 h-4 w-4 accent-[#c9a96e]" />
              <span className="text-[12px] leading-relaxed text-[#8f9bb3]">I've read and understood the risk disclosure.</span>
            </label>
          </div>
        ) : (
          <div className="ew-fade-up">
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#c9a96e]">Terms</p>
            <h2 className="mt-2 text-[20px] font-bold text-[#f4efe6]">Pool terms</h2>
            <div className="mt-3 space-y-2.5 text-[12px] leading-relaxed text-[#8f9bb3]">
              <p>• Earnings share pool revenue pro-rata after costs and adjustments (§54).</p>
              <p>• Withdrawals respect pool free liquidity — immediate or queued, never falsely promised instant.</p>
              <p>• Your position is distinct from your account balances and cannot be spent directly.</p>
              <p>• Economics shown are estimates; the ledger remains the source of truth.</p>
            </div>
            <label className="mt-5 flex cursor-pointer items-start gap-3 rounded-xl border border-[rgba(201,169,110,0.16)] bg-[#0f2038] p-3.5">
              <input type="checkbox" checked={terms} onChange={(e) => setTerms(e.target.checked)} className="mt-0.5 h-4 w-4 accent-[#c9a96e]" />
              <span className="text-[12px] leading-relaxed text-[#8f9bb3]">I accept the pool terms and LP risk disclosure.</span>
            </label>
          </div>
        )}
      </div>
      <div className="px-5 pb-6">
        {step < LP_LEARN_STEPS.length ? (
          <PrimaryButton onClick={() => setStep(step + 1)}>{step === 0 ? "Begin" : "Next"}</PrimaryButton>
        ) : (
          <PrimaryButton
            onClick={() => (step === total - 1 ? finish() : setStep(step + 1))}
            disabled={(step === LP_LEARN_STEPS.length && !eligibility) || (step === LP_LEARN_STEPS.length + 1 && !risk) || (step === LP_LEARN_STEPS.length + 2 && !terms)}
          >
            {step === total - 1 ? "Enable Liquidity Provider" : "Next"}
          </PrimaryButton>
        )}
      </div>
    </div>
  );
}

export function LPPoolsScreen() {
  const { pools, back, go, lpPositions } = useApp();
  return (
    <div className="flex h-full flex-col">
      <ScreenHeader title="Choose a pool" onBack={back} />
      <div className="flex-1 overflow-y-auto slim-scroll px-5 pb-6">
        <div className="space-y-2">
          {pools.map((p) => {
            const hasPosition = lpPositions.some((x) => x.pool_id === p.id);
            return (
              <CardBox key={p.id} onClick={() => p.status === "open" && go({ name: "lp-deposit", poolId: p.id })} className={`p-4 ${p.status !== "open" ? "opacity-55" : ""}`}>
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-[14px] font-semibold text-[#f4efe6]">{p.name}</p>
                    <p className="text-[11px] text-[#8f9bb3]">TVL {fmt(p.tvl, p.currency)} {hasPosition && "· you're in this pool"}</p>
                  </div>
                  <span className={`rounded-full border px-2.5 py-1 text-[10px] font-semibold ${p.status === "open" ? "border-[#3ecf8e]/40 text-[#3ecf8e]" : "border-[#8f9bb3]/40 text-[#8f9bb3]"}`}>
                    {p.status === "open" ? "Open" : p.status === "at_capacity" ? "At capacity" : "Unavailable"}
                  </span>
                </div>
                <div className="mt-3">
                  <div className="flex items-center justify-between text-[10.5px] text-[#8f9bb3]">
                    <span>Utilization</span>
                    <span className="tnum">{Math.round(p.utilization * 100)}%</span>
                  </div>
                  <div className="mt-1 h-1.5 rounded-full bg-[#16294a]">
                    <div className={`h-1.5 rounded-full ${p.utilization > 0.9 ? "bg-[#e05c5c]" : p.utilization > 0.7 ? "bg-[#d9a441]" : "bg-[#3ecf8e]"}`} style={{ width: `${p.utilization * 100}%` }} />
                  </div>
                </div>
                <div className="mt-3 flex items-center justify-between rounded-lg bg-[#0b1830] px-3 py-2">
                  <span className="text-[10.5px] text-[#8f9bb3]">Indicative yield (historical)</span>
                  <span className="tnum text-[12px] font-semibold text-[#e3c88f]">{(p.indicative_yield * 100).toFixed(1)}% <span className="font-normal text-[#8f9bb3]">p.a. — not guaranteed</span></span>
                </div>
              </CardBox>
            );
          })}
        </div>
        <p className="mt-4 px-1 text-[10.5px] leading-relaxed text-[#8f9bb3]">
          Only pools eligible for you are shown. EUR is at capacity — a full pool can still serve customers,
          it just can't accept new LP capital right now.
        </p>
      </div>
    </div>
  );
}

export function LPDepositScreen({ poolId, onBack }: { poolId: string; onBack: () => void }) {
  const { pools, accounts, back, toast, refresh, go } = useApp();
  const pool = pools.find((p) => p.id === poolId);
  const [amountStr, setAmountStr] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  if (!pool) return <div className="h-full"><ScreenHeader title="Pool" onBack={onBack} /><EmptyState icon="⌛" title="Loading…" body="Fetching pool details." /></div>;

  const acct = accounts.find((a) => a.currency === pool.currency && a.status === "active");
  const amount = Math.round(parseFloat(amountStr || "0") * 100);
  const free = Math.round(pool.tvl * (1 - pool.utilization));
  const yearly = amount * pool.indicative_yield;

  const submit = async () => {
    setBusy(true); setErr("");
    try {
      await api.lpDeposit({ pool_id: poolId, amount });
      toast({ title: "Liquidity provided", desc: `${fmt(amount, pool.currency)} committed to ${pool.name}.`, kind: "ok" });
      refresh();
      const positions = await api.lpPositions();
      const mine = positions.positions.find((p) => p.pool_id === poolId);
      if (mine) go({ name: "lp-position", positionId: mine.id });
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Could not provide liquidity.");
    } finally { setBusy(false); }
  };

  return (
    <div className="flex h-full flex-col">
      <ScreenHeader title="Provide liquidity" onBack={back} />
      <div className="flex-1 overflow-y-auto slim-scroll px-5 pb-4">
        <CardBox className="p-4">
          <p className="text-[14px] font-semibold text-[#f4efe6]">{pool.name}</p>
          <div className="mt-2 grid grid-cols-3 gap-2 text-center">
            <div className="rounded-lg bg-[#0b1830] py-2">
              <p className="tnum text-[12px] font-bold text-[#f4efe6]">{Math.round(pool.utilization * 100)}%</p>
              <p className="text-[9px] text-[#8f9bb3]">Utilization</p>
            </div>
            <div className="rounded-lg bg-[#0b1830] py-2">
              <p className="tnum text-[12px] font-bold text-[#e3c88f]">{(pool.indicative_yield * 100).toFixed(1)}%</p>
              <p className="text-[9px] text-[#8f9bb3]">Indicative</p>
            </div>
            <div className="rounded-lg bg-[#0b1830] py-2">
              <p className="tnum text-[12px] font-bold text-[#f4efe6]">{fmt(free, pool.currency, { grouped: false })}</p>
              <p className="text-[9px] text-[#8f9bb3]">Free liquidity</p>
            </div>
          </div>
        </CardBox>

        <div className="mt-5 text-center">
          <div className="flex items-baseline justify-center gap-1">
            <span className="text-[18px] text-[#c9a96e]">{fmt(0, pool.currency).slice(0, 1)}</span>
            <input
              inputMode="decimal"
              value={amountStr}
              onChange={(e) => setAmountStr(e.target.value.replace(/[^0-9.]/g, ""))}
              placeholder="0.00"
              className="tnum w-[180px] bg-transparent text-center text-[38px] font-bold tracking-tight text-[#f4efe6] outline-none placeholder:text-[#8f9bb3]/40"
            />
          </div>
          {acct && <p className="tnum text-[11px] text-[#8f9bb3]">Available {pool.currency}: {fmt(acct.available, pool.currency)}</p>}
          {amount > 0 && (
            <p className="tnum mt-2 text-[12px] text-[#8f9bb3]">
              Estimated first-year economics at current yield: <span className="font-semibold text-[#3ecf8e]">{fmt(Math.round(yearly), pool.currency)}</span> — indicative, not guaranteed.
            </p>
          )}
        </div>

        <CardBox className="mt-5 p-4">
          <p className="text-[12px] font-semibold text-[#f4efe6]">What happens to your money</p>
          <div className="mt-2 space-y-1.5 text-[11.5px] leading-relaxed text-[#8f9bb3]">
            <p>1. It leaves your {pool.currency} available balance immediately.</p>
            <p>2. It's committed to the {pool.currency} corridor pool — separate from your balances.</p>
            <p>3. Earnings accrue from real corridor usage; economics settle to your position.</p>
            <p>4. Withdraw any time — immediate when free liquidity exists, queued when it doesn't.</p>
          </div>
        </CardBox>
        {err && <p className="mt-3 rounded-lg border border-[#e05c5c]/30 bg-[#e05c5c]/10 px-3 py-2 text-[12px] text-[#e05c5c]">{err}</p>}
      </div>
      <div className="px-5 pb-6">
        <PrimaryButton onClick={submit} disabled={amount <= 0 || !acct || amount > (acct?.available ?? 0)} loading={busy}>
          Confirm · Provide {fmt(amount, pool.currency)}
        </PrimaryButton>
      </div>
    </div>
  );
}

export function LPPositionScreen({ positionId, onBack }: { positionId: string; onBack: () => void }) {
  const { lpPositions, pools, lpTxns, back, go } = useApp();
  const p = lpPositions.find((x) => x.id === positionId);
  const pool = pools.find((x) => x.id === p?.pool_id);
  const txns = lpTxns.filter((t) => t.position_id === positionId);

  if (!p || !pool) {
    return <div className="h-full"><ScreenHeader title="Position" onBack={onBack} /><EmptyState icon="⌛" title="Loading…" body="Fetching your position." /></div>;
  }

  const current = p.principal + p.earned + p.unrealized;

  return (
    <div className="h-full overflow-y-auto slim-scroll pb-24">
      <ScreenHeader title={pool.name} onBack={back} />
      <div className="px-5">
        <p className="text-[11px] font-medium uppercase tracking-[0.14em] text-[#8f9bb3]">Current value</p>
        <div className="mt-1 flex items-baseline gap-2">
          <Money minor={current} ccy={p.currency} className="text-[32px] font-bold tracking-tight text-[#f4efe6]" />
          <span className="ew-pulse text-[11px] font-semibold text-[#3ecf8e]">● accruing</span>
        </div>

        <CardBox className="mt-4 divide-y divide-[#16294a] overflow-hidden">
          <LRow label="Contributed principal" value={fmt(p.principal, p.currency)} />
          <LRow label="Realized earnings" value={fmt(p.earned, p.currency)} />
          <LRow label="Unrealized (estimating)" value={fmt(p.unrealized, p.currency)} accent />
          <LRow label="Status" value="Active" />
        </CardBox>

        <div className="mt-3">
          <div className="flex items-center justify-between text-[10.5px] text-[#8f9bb3]">
            <span>Pool utilization</span>
            <span className="tnum">{Math.round(pool.utilization * 100)}% · your pool remains active, no action required (§57)</span>
          </div>
          <div className="mt-1 h-1.5 rounded-full bg-[#16294a]">
            <div className={`h-1.5 rounded-full ${pool.utilization > 0.9 ? "bg-[#e05c5c]" : pool.utilization > 0.7 ? "bg-[#d9a441]" : "bg-[#3ecf8e]"}`} style={{ width: `${pool.utilization * 100}%` }} />
          </div>
        </div>

        <CardBox className="mt-4 p-4">
          <p className="text-[12px] font-semibold text-[#f4efe6]">How you earn (§54)</p>
          <p className="tnum mt-2 text-[11.5px] leading-relaxed text-[#8f9bb3]">
            Gross pool revenue − applicable costs − adjustments = LP economics, shared pro-rata.
            Current indicative yield {(pool.indicative_yield * 100).toFixed(1)}% is historical — not a promise.
          </p>
        </CardBox>

        <div className="mt-4 grid grid-cols-2 gap-2">
          <button onClick={() => go({ name: "lp-withdraw", positionId: p.id })} className="rounded-xl border border-[rgba(201,169,110,0.3)] py-3 text-[12.5px] font-semibold text-[#e3c88f]">
            Withdraw liquidity
          </button>
          <button onClick={() => go({ name: "lp-deposit", poolId: pool.id })} className="rounded-xl border border-[rgba(201,169,110,0.14)] py-3 text-[12.5px] font-medium text-[#8f9bb3]">
            Add more
          </button>
        </div>

        <div className="mt-6">
          <SectionTitle>LP history</SectionTitle>
          <CardBox className="divide-y divide-[#16294a] overflow-hidden">
            {txns.length === 0 ? (
              <p className="px-4 py-6 text-center text-[12px] text-[#8f9bb3]">Deposits, earnings and withdrawals will appear here.</p>
            ) : (
              txns.slice(0, 10).map((t) => (
                <div key={t.id} className="flex items-center justify-between px-4 py-3">
                  <div>
                    <p className="text-[12.5px] font-medium capitalize text-[#f4efe6]">{t.type.replace("_", " ")}</p>
                    <p className="text-[10.5px] text-[#8f9bb3]">{timeAgo(t.created_at)}{t.note ? ` · ${t.note}` : ""}</p>
                  </div>
                  <div className="text-right">
                    <Money minor={t.amount} ccy={p.currency} sign={t.type === "deposit" ? false : true} className={`block text-[13px] font-semibold ${t.type === "withdraw_executed" || t.type === "withdraw_request" ? "text-[#f4efe6]" : "text-[#3ecf8e]"}`} />
                    <p className="text-[9.5px] uppercase tracking-wider text-[#8f9bb3]">{t.status}</p>
                  </div>
                </div>
              ))
            )}
          </CardBox>
        </div>
      </div>
    </div>
  );
}

function LRow({ label, value, accent }: { label: string; value: string; accent?: boolean }) {
  return (
    <div className="flex items-center justify-between px-4 py-3">
      <span className="text-[12.5px] text-[#8f9bb3]">{label}</span>
      <span className={`tnum text-[13.5px] font-semibold ${accent ? "text-[#3ecf8e]" : "text-[#f4efe6]"}`}>{value}</span>
    </div>
  );
}

export function LPWithdrawScreen({ positionId, onBack }: { positionId: string; onBack: () => void }) {
  const { lpPositions, pools, back, toast, refresh } = useApp();
  const p = lpPositions.find((x) => x.id === positionId);
  const pool = pools.find((x) => x.id === p?.pool_id);
  const [amountStr, setAmountStr] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [done, setDone] = useState<{ immediate: boolean } | null>(null);

  if (!p || !pool) return null;
  const amount = Math.round(parseFloat(amountStr || "0") * 100);
  const free = Math.round(pool.tvl * (1 - pool.utilization));
  const immediate = amount <= free;

  const submit = async () => {
    setBusy(true); setErr("");
    try {
      const w = await api.lpWithdraw({ position_id: positionId, amount });
      setDone({ immediate: w.status === "pending" });
      refresh();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Withdrawal failed.");
    } finally { setBusy(false); }
  };

  if (done) {
    return (
      <div className="flex h-full flex-col">
        <div className="flex flex-1 flex-col items-center justify-center px-8 text-center">
          <div className={`flex h-20 w-20 items-center justify-center rounded-full text-[34px] ${done.immediate ? "bg-[#3ecf8e]/15 text-[#3ecf8e]" : "bg-[#d9a441]/15 text-[#d9a441]"}`} aria-hidden>
            {done.immediate ? "✓" : "⏳"}
          </div>
          <h2 className="mt-5 text-[20px] font-bold text-[#f4efe6]">{done.immediate ? "Withdrawal executing" : "Withdrawal requested"}</h2>
          <p className="mt-2 max-w-[280px] text-[12.5px] leading-relaxed text-[#8f9bb3]">
            {done.immediate
              ? "Free pool liquidity detected — your funds settle back to your balance momentarily."
              : "Pool utilization is high. Your request is queued and will execute the moment liquidity frees up. Never promised instant when it isn't (§56)."}
          </p>
        </div>
        <div className="px-5 pb-6">
          <PrimaryButton onClick={() => { onBack(); onBack(); }}>Done</PrimaryButton>
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-full flex-col">
      <ScreenHeader title="Withdraw liquidity" onBack={back} />
      <div className="flex-1 overflow-y-auto slim-scroll px-5 pb-4">
        <div className="text-center">
          <div className="flex items-baseline justify-center gap-1">
            <span className="text-[18px] text-[#c9a96e]">{fmt(0, p.currency).slice(0, 1)}</span>
            <input
              inputMode="decimal"
              autoFocus
              value={amountStr}
              onChange={(e) => setAmountStr(e.target.value.replace(/[^0-9.]/g, ""))}
              placeholder="0.00"
              className="tnum w-[180px] bg-transparent text-center text-[38px] font-bold tracking-tight text-[#f4efe6] outline-none placeholder:text-[#8f9bb3]/40"
            />
          </div>
          <p className="tnum text-[11px] text-[#8f9bb3]">Committed principal: {fmt(p.principal, p.currency)}</p>
        </div>
        <CardBox className="mt-5 px-4 py-2">
          <div className="flex items-center justify-between py-2.5">
            <span className="text-[12.5px] text-[#8f9bb3]">Pool free liquidity</span>
            <span className="tnum text-[13px] text-[#f4efe6]">{fmt(free, pool.currency)}</span>
          </div>
          <div className="flex items-center justify-between border-t border-[#16294a] py-2">
            <span className="text-[12.5px] text-[#8f9bb3]">Availability</span>
            <span className={`text-[13px] font-semibold ${amount === 0 ? "text-[#8f9bb3]" : immediate ? "text-[#3ecf8e]" : "text-[#d9a441]"}`}>
              {amount === 0 ? "—" : immediate ? "Immediately available" : "Queued — utilization high"}
            </span>
          </div>
        </CardBox>
        {err && <p className="mt-3 rounded-lg border border-[#e05c5c]/30 bg-[#e05c5c]/10 px-3 py-2 text-[12px] text-[#e05c5c]">{err}</p>}
        <p className="mt-3 px-1 text-[10.5px] leading-relaxed text-[#8f9bb3]">
          Sensitive LP operations carry stronger confirmation — step-up auth applies before execution (§76).
        </p>
      </div>
      <div className="px-5 pb-6">
        <PrimaryButton onClick={submit} disabled={amount <= 0 || amount > p.principal} loading={busy}>
          Confirm withdrawal of {fmt(amount, p.currency)}
        </PrimaryButton>
      </div>
    </div>
  );
}
