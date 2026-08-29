"use client";

/** Shared visual primitives — Elsewhere design system (Master Plan §90). */
import React from "react";
import { CURRENCIES } from "@/lib/currencies";

export function sym(ccy: string): string {
  return CURRENCIES[ccy]?.symbol ?? "";
}

export function fmt(minor: number, ccy: string, opts?: { sign?: boolean; grouped?: boolean }): string {
  const p = CURRENCIES[ccy]?.precision ?? 2;
  const abs = Math.abs(minor);
  const intPart = Math.floor(abs / 10 ** p);
  const frac = (abs % 10 ** p).toString().padStart(p, "0");
  const groupedInt = opts?.grouped === false ? intPart.toString() : intPart.toLocaleString("en-US");
  const sign = minor < 0 ? "−" : opts?.sign ? "+" : "";
  return `${sign}${sym(ccy)}${groupedInt}${p > 0 ? `.${frac}` : ""}`;
}

export function fmtRate(r: number): string {
  if (r >= 100) return r.toFixed(2);
  if (r >= 1) return r.toFixed(4);
  return r.toFixed(6);
}

export function timeAgo(ts: number): string {
  const s = Math.max(1, Math.floor((Date.now() - ts) / 1000));
  if (s < 60) return `${s}s ago`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  const d = Math.floor(h / 24);
  return `${d}d ago`;
}

export function clock(ts: number): string {
  return new Date(ts).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
}

export function dateLong(ts: number): string {
  return new Date(ts).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
}

/* ---------------- status (§69: never color-only) ---------------- */

export const STATUS_META: Record<string, { glyph: string; label: string; cls: string }> = {
  completed: { glyph: "✓", label: "Completed", cls: "text-[#3ecf8e] border-[#3ecf8e]/30 bg-[#3ecf8e]/10" },
  processing: { glyph: "●", label: "Processing", cls: "text-[#d9a441] border-[#d9a441]/30 bg-[#d9a441]/10" },
  pending: { glyph: "●", label: "Pending", cls: "text-[#d9a441] border-[#d9a441]/30 bg-[#d9a441]/10" },
  held: { glyph: "◌", label: "Held", cls: "text-[#e3c88f] border-[#e3c88f]/30 bg-[#e3c88f]/10" },
  unknown: { glyph: "?", label: "Being confirmed", cls: "text-[#8f9bb3] border-[#8f9bb3]/30 bg-[#8f9bb3]/10" },
  failed: { glyph: "!", label: "Failed", cls: "text-[#e05c5c] border-[#e05c5c]/30 bg-[#e05c5c]/10" },
};

export function StatusBadge({ status, small }: { status: string; small?: boolean }) {
  const m = STATUS_META[status] ?? STATUS_META.processing;
  return (
    <span className={`inline-flex items-center gap-1 rounded-full border ${m.cls} ${small ? "px-1.5 py-0.5 text-[9px]" : "px-2 py-0.5 text-[10px]"} font-medium tracking-wide`}>
      <span aria-hidden>{m.glyph}</span>
      {m.label}
    </span>
  );
}

export function Money({ minor, ccy, className, sign }: { minor: number; ccy: string; className?: string; sign?: boolean }) {
  return <span className={`tnum ${className ?? ""}`}>{fmt(minor, ccy, { sign })}</span>;
}

export function Avatar({ name, hue, size = 36 }: { name: string; hue: number; size?: number }) {
  const initials = name.split(" ").map((w) => w[0]).slice(0, 2).join("").toUpperCase();
  return (
    <div
      className="flex items-center justify-center rounded-full font-semibold text-[#0a1628]"
      style={{
        width: size,
        height: size,
        fontSize: size * 0.36,
        background: `linear-gradient(135deg, hsl(${hue} 45% 72%), hsl(${(hue + 40) % 360} 50% 58%))`,
      }}
      aria-hidden
    >
      {initials}
    </div>
  );
}

export function SectionTitle({ children, action }: { children: React.ReactNode; action?: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between px-1 pb-2 pt-1">
      <h3 className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#8f9bb3]">{children}</h3>
      {action}
    </div>
  );
}

export function CardBox({ children, className, onClick }: { children: React.ReactNode; className?: string; onClick?: () => void }) {
  return (
    <div
      onClick={onClick}
      className={`rounded-2xl border border-[rgba(201,169,110,0.14)] bg-[#0f2038] ${onClick ? "cursor-pointer transition-colors hover:border-[rgba(201,169,110,0.35)]" : ""} ${className ?? ""}`}
    >
      {children}
    </div>
  );
}

export function PrimaryButton({
  children,
  onClick,
  disabled,
  loading,
  full,
  type,
}: {
  children: React.ReactNode;
  onClick?: () => void;
  disabled?: boolean;
  loading?: boolean;
  full?: boolean;
  type?: "button" | "submit";
}) {
  return (
    <button
      type={type ?? "button"}
      onClick={onClick}
      disabled={disabled || loading}
      className={`h-12 rounded-xl bg-gradient-to-b from-[#e3c88f] to-[#c9a96e] text-[13px] font-semibold text-[#0a1628] shadow-[0_8px_24px_rgba(201,169,110,0.25)] transition-all active:scale-[0.98] disabled:opacity-40 disabled:shadow-none ${(full ?? true) ? "w-full" : ""}`}
    >
      {loading ? <span className="inline-block h-4 w-4 animate-spin rounded-full border-2 border-[#0a1628]/30 border-t-[#0a1628]" /> : children}
    </button>
  );
}

export function GhostButton({ children, onClick, className }: { children: React.ReactNode; onClick?: () => void; className?: string }) {
  return (
    <button
      onClick={onClick}
      className={`h-11 rounded-xl border border-[rgba(201,169,110,0.25)] bg-transparent text-[13px] font-medium text-[#e3c88f] transition-colors hover:bg-[#c9a96e]/10 ${className ?? ""}`}
    >
      {children}
    </button>
  );
}

export function Field({
  label,
  value,
  onChange,
  placeholder,
  type = "text",
  prefix,
  autoFocus,
  inputMode,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  type?: string;
  prefix?: string;
  autoFocus?: boolean;
  inputMode?: "text" | "numeric" | "email" | "decimal";
}) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-[11px] font-medium uppercase tracking-wider text-[#8f9bb3]">{label}</span>
      <div className="flex h-12 items-center rounded-xl border border-[rgba(201,169,110,0.2)] bg-[#0b1830] px-3.5 focus-within:border-[#c9a96e]">
        {prefix && <span className="mr-2 text-[#8f9bb3]">{prefix}</span>}
        <input
          type={type}
          inputMode={inputMode}
          value={value}
          autoFocus={autoFocus}
          placeholder={placeholder}
          onChange={(e) => onChange(e.target.value)}
          className="w-full bg-transparent text-[15px] text-[#f4efe6] outline-none placeholder:text-[#8f9bb3]/50"
        />
      </div>
    </label>
  );
}

export function FeeRow({ label, value, bold, accent }: { label: string; value: string; bold?: boolean; accent?: boolean }) {
  return (
    <div className="flex items-center justify-between py-2">
      <span className={`text-[13px] ${bold ? "font-semibold text-[#f4efe6]" : "text-[#8f9bb3]"}`}>{label}</span>
      <span className={`tnum text-[14px] ${bold ? "font-bold" : ""} ${accent ? "text-[#3ecf8e]" : "text-[#f4efe6]"}`}>{value}</span>
    </div>
  );
}

export function Timeline({ steps }: { steps: { label: string; state: string; note?: string }[] }) {
  return (
    <div className="space-y-0">
      {steps.map((s, i) => (
        <div key={i} className="relative flex gap-3 pb-4 last:pb-0">
          {i < steps.length - 1 && (
            <div
              className={`absolute left-[9px] top-6 h-[calc(100%-16px)] w-[2px] rounded ${s.state === "done" ? "bg-[#3ecf8e]/50" : "bg-[#16294a]"}`}
            />
          )}
          <div
            className={`z-10 mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[10px] font-bold ${
              s.state === "done"
                ? "bg-[#3ecf8e]/15 text-[#3ecf8e] ring-1 ring-[#3ecf8e]/40"
                : s.state === "active"
                  ? "bg-[#d9a441]/15 text-[#d9a441] ring-1 ring-[#d9a441]/50 ew-pulse"
                  : s.state === "failed"
                    ? "bg-[#e05c5c]/15 text-[#e05c5c] ring-1 ring-[#e05c5c]/50"
                    : "bg-[#16294a] text-[#8f9bb3] ring-1 ring-[#16294a]"
            }`}
            aria-hidden
          >
            {s.state === "done" ? "✓" : s.state === "active" ? "●" : s.state === "failed" ? "!" : ""}
          </div>
          <div className="min-w-0">
            <p className={`text-[13px] font-medium ${s.state === "queued" ? "text-[#8f9bb3]" : "text-[#f4efe6]"}`}>{s.label}</p>
            {s.note && <p className="mt-0.5 text-[11px] leading-snug text-[#8f9bb3]">{s.note}</p>}
          </div>
        </div>
      ))}
    </div>
  );
}

export function ScreenHeader({ title, onBack, right }: { title: string; onBack?: () => void; right?: React.ReactNode }) {
  return (
    <div className="sticky top-0 z-20 flex h-14 items-center gap-2 bg-[#0a1628]/90 px-4 backdrop-blur-md">
      {onBack && (
        <button onClick={onBack} aria-label="Back" className="flex h-9 w-9 items-center justify-center rounded-full text-[#e3c88f] hover:bg-[#16294a]">
          ←
        </button>
      )}
      <h2 className="flex-1 truncate text-[16px] font-semibold text-[#f4efe6]">{title}</h2>
      {right}
    </div>
  );
}

export function EmptyState({ icon, title, body }: { icon: string; title: string; body: string }) {
  return (
    <div className="flex flex-col items-center gap-2 px-8 py-12 text-center">
      <div className="flex h-14 w-14 items-center justify-center rounded-full bg-[#16294a] text-2xl" aria-hidden>{icon}</div>
      <p className="text-[14px] font-semibold text-[#f4efe6]">{title}</p>
      <p className="text-[12px] leading-relaxed text-[#8f9bb3]">{body}</p>
    </div>
  );
}

export function ToastStack({ toasts }: { toasts: { id: number; title: string; desc?: string; kind: string }[] }) {
  return (
    <div className="pointer-events-none absolute inset-x-3 top-3 z-50 space-y-2">
      {toasts.map((t) => (
        <div
          key={t.id}
          className={`ew-fade-up rounded-xl border px-3.5 py-2.5 backdrop-blur-md ${
            t.kind === "error"
              ? "border-[#e05c5c]/40 bg-[#2a1015]/95"
              : t.kind === "warn"
                ? "border-[#d9a441]/40 bg-[#241a08]/95"
                : t.kind === "ok"
                  ? "border-[#3ecf8e]/40 bg-[#0a1f18]/95"
                  : "border-[rgba(201,169,110,0.35)] bg-[#0f2038]/95"
          }`}
          role="status"
        >
          <p className="text-[12.5px] font-semibold text-[#f4efe6]">{t.title}</p>
          {t.desc && <p className="mt-0.5 text-[11px] leading-snug text-[#8f9bb3]">{t.desc}</p>}
        </div>
      ))}
    </div>
  );
}
