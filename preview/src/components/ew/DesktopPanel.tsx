"use client";

/** Desktop companion panel — the product story + the "machine underneath" (§98)
 *  live trace + the ops reconciliation desk (§88). */
import React, { useEffect, useState } from "react";
import { useApp, totalInUSDClient } from "@/lib/desktop-helpers";
import { api, type Reconciliation } from "@/lib/api";
import { fmt, fmtRate, clock } from "./primitives";

const KIND_COLOR: Record<string, string> = {
  ok: "#3ecf8e",
  info: "#8f9bb3",
  warn: "#d9a441",
  hold: "#e3c88f",
};

const STAGES = [
  "Identity", "Compliance", "Risk", "FX", "Liquidity", "Money Engine",
  "Ledger", "Routing", "Partner", "Settlement", "Reconciliation", "Support", "System",
];

export function DesktopPanel() {
  const { me, accounts, txns, trace, lpPositions } = useApp();
  const [rates, setRates] = useState<{ pair: string; rate: number }[]>([]);
  const [tab, setTab] = useState<"trace" | "ops">("trace");
  const [recon, setRecon] = useState<Reconciliation | null>(null);

  useEffect(() => {
    const load = () => api.rates().then((r) => setRates(r.rates)).catch(() => {});
    load();
    const iv = setInterval(load, 4000);
    return () => clearInterval(iv);
  }, []);

  useEffect(() => {
    if (!me) return;
    const load = () => api.reconciliation().then(setRecon).catch(() => {});
    load();
    const iv = setInterval(load, 2500);
    return () => clearInterval(iv);
  }, [me]);

  const total = totalInUSDClient(accounts);

  return (
    <div className="flex h-full max-h-[860px] w-[420px] flex-col">
      {/* brand */}
      <div className="flex items-center gap-3.5">
        <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-[rgba(201,169,110,0.4)] bg-[#0f2038] text-xl text-[#c9a96e]">⇄</div>
        <div>
          <h1 className="text-[22px] font-bold tracking-[0.08em] text-[#f4efe6]">ELSEWHERE</h1>
          <p className="text-[11px] tracking-wide text-[#8f9bb3]">One financial home. Many currencies.</p>
        </div>
      </div>

      {/* live stats */}
      <div className="mt-6 grid grid-cols-3 gap-2">
        <Stat label="Portfolio" value={me ? fmt(total, "USD") : "—"} />
        <Stat label="Transactions" value={me ? txns.length.toString() : "—"} />
        <Stat label="LP positions" value={me ? lpPositions.length.toString() : "—"} />
      </div>

      {/* rates ticker */}
      <div className="mt-4 rounded-2xl border border-[rgba(201,169,110,0.14)] bg-[#0b1526] p-3.5">
        <p className="mb-2 text-[10px] font-semibold uppercase tracking-[0.16em] text-[#8f9bb3]">Live corridor rates</p>
        <div className="grid grid-cols-2 gap-x-4 gap-y-1">
          {rates.slice(0, 6).map((r) => (
            <div key={r.pair} className="flex items-center justify-between">
              <span className="text-[11.5px] text-[#8f9bb3]">{r.pair}</span>
              <span className="tnum text-[11.5px] font-medium text-[#e3c88f]">{fmtRate(r.rate)}</span>
            </div>
          ))}
        </div>
      </div>

      {/* tab switch */}
      <div className="mt-4 flex gap-1.5">
        <TabBtn active={tab === "trace"} onClick={() => setTab("trace")}>The machine underneath</TabBtn>
        <TabBtn active={tab === "ops"} onClick={() => setTab("ops")}>Ops · reconciliation</TabBtn>
      </div>

      {tab === "trace" ? (
        <div className="mt-2 flex min-h-0 flex-1 flex-col rounded-2xl border border-[rgba(201,169,110,0.14)] bg-[#0b1526] p-3.5">
          <div className="mb-2 flex items-center justify-between">
            <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-[#8f9bb3]">Engine trace · §98</p>
            <span className="flex items-center gap-1.5 text-[10px] text-[#3ecf8e]">
              <span className="ew-pulse inline-block h-1.5 w-1.5 rounded-full bg-[#3ecf8e]" /> live
            </span>
          </div>
          <div className="no-scrollbar mb-3 flex flex-wrap gap-1">
            {STAGES.map((s, i) => (
              <span key={s} className="rounded border border-[rgba(201,169,110,0.12)] px-1.5 py-0.5 text-[8.5px] text-[#8f9bb3]">
                {s}{i < STAGES.length - 1 && <span className="ml-1 text-[#c9a96e]/60">→</span>}
              </span>
            ))}
          </div>
          <div className="slim-scroll min-h-0 flex-1 space-y-1.5 overflow-y-auto pr-1">
            {trace.length === 0 && (
              <p className="py-8 text-center text-[11px] text-[#8f9bb3]/60">
                Every number in the phone traces back to this machine.
                Move money to watch it work.
              </p>
            )}
            {trace.map((t) => (
              <div key={t.id} className="flex items-start gap-2 rounded-lg bg-[#0f2038]/60 px-2.5 py-1.5">
                <span className="mt-0.5 h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: KIND_COLOR[t.kind] ?? "#8f9bb3" }} />
                <div className="min-w-0 flex-1">
                  <div className="flex items-baseline justify-between gap-2">
                    <p className="text-[10px] font-semibold uppercase tracking-wider" style={{ color: KIND_COLOR[t.kind] ?? "#8f9bb3" }}>{t.stage}</p>
                    <span className="tnum shrink-0 text-[9px] text-[#8f9bb3]/60">{clock(t.at)}</span>
                  </div>
                  <p className="truncate text-[11px] text-[#c8cfda]">{t.detail}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : (
        <OpsView recon={recon} />
      )}

      {/* footer */}
      <div className="mt-4 flex items-center justify-between text-[9.5px] text-[#8f9bb3]/60">
        <span>FastAPI + SQLAlchemy + Alembic · NativeScript-Vue client</span>
        <span>Master Plan §98</span>
      </div>
    </div>
  );
}

function OpsView({ recon }: { recon: Reconciliation | null }) {
  if (!recon) {
    return (
      <div className="mt-2 flex min-h-0 flex-1 items-center justify-center rounded-2xl border border-[rgba(201,169,110,0.14)] bg-[#0b1526]">
        <p className="text-[11px] text-[#8f9bb3]/60">Reading the ledger…</p>
      </div>
    );
  }
  const funnelMap: Record<string, number> = {};
  recon.funnel.forEach((f) => { funnelMap[f.status] = (funnelMap[f.status] ?? 0) + f.count; });
  return (
    <div className="slim-scroll mt-2 min-h-0 flex-1 space-y-2.5 overflow-y-auto rounded-2xl border border-[rgba(201,169,110,0.14)] bg-[#0b1526] p-3.5 pr-1">
      <div className="flex items-center justify-between">
        <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-[#8f9bb3]">Ledger reconciliation · §88</p>
        <span className="flex items-center gap-1.5 rounded-full border border-[rgba(201,169,110,0.2)] px-2 py-0.5 text-[9.5px]"
              style={{ color: recon.healthy ? "#3ecf8e" : "#e06c5f" }}>
          <span className="h-1.5 w-1.5 rounded-full" style={{ background: recon.healthy ? "#3ecf8e" : "#e06c5f" }} />
          {recon.healthy ? "in balance" : "BREAK"}
        </span>
      </div>

      {/* conservation */}
      <Section title="Conservation — Σ signed entries per currency">
        <div className="grid grid-cols-3 gap-1.5">
          {recon.conservation.map((c) => (
            <Chip key={c.currency} label={c.currency} value={c.balanced ? "0 ✓" : fmt(c.total, c.currency)} ok={c.balanced} />
          ))}
        </div>
      </Section>

      {/* my accounts ledger truth */}
      <Section title="My accounts — ledger vs balance projection">
        <div className="space-y-1">
          {recon.my_accounts.map((a) => (
            <Row key={a.currency} left={a.available_label} right={a.balanced ? "ledger ✓" : `Δ ${a.ledger_posted - a.projected}`} ok={a.balanced} />
          ))}
        </div>
      </Section>

      {/* fx book */}
      <Section title="House FX book — net position">
        <div className="grid grid-cols-3 gap-1.5">
          {recon.fx_book.length === 0 && <span className="text-[10px] text-[#8f9bb3]/60">flat</span>}
          {recon.fx_book.map((f) => (
            <Chip key={f.currency} label={f.currency} value={fmt(f.net_position, f.currency)} ok={true} />
          ))}
        </div>
      </Section>

      {/* lp */}
      <Section title="LP pools — ledger cash vs position liability">
        <div className="space-y-1">
          {recon.lp_pools.map((p) => (
            <Row key={p.pool_id} left={`${p.name} · ${p.currency}`} right={`Δ ${p.delta}`} ok={p.delta === 0}
                 sub={`${(p.utilization * 100).toFixed(0)}% utilized`} />
          ))}
        </div>
      </Section>

      {/* funnel */}
      <Section title="Transaction funnel">
        <div className="flex flex-wrap gap-1.5">
          {Object.entries(funnelMap).map(([s, n]) => (
            <span key={s} className="rounded-md border border-[rgba(201,169,110,0.12)] bg-[#0f2038]/60 px-2 py-0.5 text-[9.5px] text-[#c8cfda]">
              {s} <b className="tnum text-[#e3c88f]">{n}</b>
            </span>
          ))}
        </div>
      </Section>

      {/* disputes + stuck */}
      <Section title="Investigations">
        <div className="flex flex-wrap gap-1.5">
          {recon.disputes.map((d) => (
            <span key={d.status} className="rounded-md border border-[rgba(201,169,110,0.12)] bg-[#0f2038]/60 px-2 py-0.5 text-[9.5px] text-[#c8cfda]">
              {d.status} <b className="tnum text-[#e3c88f]">{d.count}</b>
            </span>
          ))}
          {recon.disputes.length === 0 && <span className="text-[10px] text-[#8f9bb3]/60">none open</span>}
        </div>
        <Row left="Stuck past reconcile deadline" right={recon.stuck_past_deadline === 0 ? "0 ✓" : String(recon.stuck_past_deadline)}
             ok={recon.stuck_past_deadline === 0} />
      </Section>

      <p className="pb-1 text-center text-[9px] text-[#8f9bb3]/50">
        Refreshed every 2.5s · ledger is the source of truth, balances are projections
      </p>
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div>
      <p className="mb-1.5 text-[9px] font-semibold uppercase tracking-[0.14em] text-[#8f9bb3]/80">{title}</p>
      {children}
    </div>
  );
}

function Row({ left, right, ok, sub }: { left: string; right: string; ok: boolean; sub?: string }) {
  return (
    <div className="flex items-center justify-between rounded-lg bg-[#0f2038]/60 px-2.5 py-1.5">
      <div>
        <p className="text-[10.5px] text-[#c8cfda]">{left}</p>
        {sub && <p className="text-[8.5px] text-[#8f9bb3]/70">{sub}</p>}
      </div>
      <span className="tnum text-[10.5px] font-medium" style={{ color: ok ? "#3ecf8e" : "#e06c5f" }}>{right}</span>
    </div>
  );
}

function Chip({ label, value, ok }: { label: string; value: string; ok: boolean }) {
  return (
    <div className="rounded-lg bg-[#0f2038]/60 px-2 py-1.5">
      <p className="text-[8.5px] uppercase tracking-wider text-[#8f9bb3]/80">{label}</p>
      <p className="tnum text-[11px] font-semibold" style={{ color: ok ? "#3ecf8e" : "#e06c5f" }}>{value}</p>
    </div>
  );
}

function TabBtn({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button onClick={onClick}
      className={`flex-1 rounded-xl border px-3 py-1.5 text-[10px] font-semibold uppercase tracking-[0.12em] transition-colors ${
        active
          ? "border-[rgba(201,169,110,0.45)] bg-[#0f2038] text-[#e3c88f]"
          : "border-[rgba(201,169,110,0.12)] bg-transparent text-[#8f9bb3] hover:text-[#c8cfda]"
      }`}>
      {children}
    </button>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl border border-[rgba(201,169,110,0.14)] bg-[#0b1526] px-3 py-2.5">
      <p className="text-[9px] font-semibold uppercase tracking-[0.14em] text-[#8f9bb3]">{label}</p>
      <p className="tnum mt-0.5 truncate text-[15px] font-bold text-[#f4efe6]">{value}</p>
    </div>
  );
}
