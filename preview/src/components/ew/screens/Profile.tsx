"use client";

/** Profile cluster — §42–47: profile, verification, security/devices, notifications, limits, support, legal */
import React, { useEffect, useState } from "react";
import { useApp } from "@/lib/app-context";
import { api } from "@/lib/api";
import { SUPPORT_TOPICS } from "@/lib/demo-constants";
import {
  Avatar, CardBox, EmptyState, PrimaryButton, ScreenHeader, SectionTitle, fmt, timeAgo,
} from "../primitives";

const VERIF_META: Record<string, { label: string; cls: string }> = {
  not_started: { label: "Not started", cls: "text-[#8f9bb3] border-[#8f9bb3]/30" },
  in_progress: { label: "In progress", cls: "text-[#d9a441] border-[#d9a441]/40 ew-pulse" },
  verified: { label: "✓ Verified", cls: "text-[#3ecf8e] border-[#3ecf8e]/40" },
  needs_info: { label: "Needs information", cls: "text-[#d9a441] border-[#d9a441]/40" },
  rejected: { label: "Rejected", cls: "text-[#e05c5c] border-[#e05c5c]/40" },
};

export function ProfileScreen() {
  const { me, go, logout, accounts, lpPositions, refresh, toast } = useApp();
  if (!me) return null;
  const p = me.profile;
  const v = VERIF_META[p.verification] ?? VERIF_META.not_started;

  const setIncident = (on: boolean) => { api.setIncident(on).then(() => { refresh(); toast({ title: on ? "Incident mode on" : "Incident cleared", kind: "info" }); }).catch(() => {}); };
  const setRestricted = (on: boolean) => { api.setRestricted(on).then(() => { refresh(); toast({ title: on ? "Restrictions applied" : "Restrictions lifted", kind: "info" }); }).catch(() => {}); };

  return (
    <div className="h-full overflow-y-auto slim-scroll pb-24">
      <div className="px-5 pt-7">
        <div className="flex items-center gap-4">
          <Avatar name={`${p.first_name} ${p.last_name}`} hue={42} size={56} />
          <div className="flex-1">
            <h1 className="text-[19px] font-bold tracking-tight text-[#f4efe6]">{p.first_name} {p.last_name}</h1>
            <p className="text-[11.5px] text-[#8f9bb3]">{p.email}</p>
            <span className={`mt-1.5 inline-block rounded-full border px-2.5 py-0.5 text-[10px] font-semibold ${v.cls}`}>{v.label}</span>
          </div>
        </div>

        <div className="mt-5 grid grid-cols-3 gap-2 text-center">
          <div className="rounded-xl border border-[rgba(201,169,110,0.14)] bg-[#0f2038] py-3">
            <p className="text-[15px] font-bold text-[#f4efe6]">{accounts.filter((a) => a.status === "active").length}</p>
            <p className="text-[9.5px] uppercase tracking-wider text-[#8f9bb3]">Currencies</p>
          </div>
          <div className="rounded-xl border border-[rgba(201,169,110,0.14)] bg-[#0f2038] py-3">
            <p className="text-[15px] font-bold text-[#f4efe6]">{me.limits.find((l) => l.kind === "daily_send")?.cap === 100_000_000 ? "Tier 2" : `Tier ${p.kyc_tier}`}</p>
            <p className="text-[9.5px] uppercase tracking-wider text-[#8f9bb3]">Level</p>
          </div>
          <div className="rounded-xl border border-[rgba(201,169,110,0.14)] bg-[#0f2038] py-3">
            <p className="text-[15px] font-bold text-[#f4efe6]">{p.country}</p>
            <p className="text-[9.5px] uppercase tracking-wider text-[#8f9bb3]">{p.flag} Country</p>
          </div>
        </div>
      </div>

      <div className="mt-6 px-5">
        <SectionTitle>Account</SectionTitle>
        <CardBox className="divide-y divide-[#16294a] overflow-hidden">
          <Row icon="🪪" label="Personal information" onClick={() => toastStub()} />
          <Row icon="🛡" label="Verification" hint={VERIF_META[p.verification]?.label} onClick={() => go({ name: "verification" })} />
          <Row icon="🔒" label="Security & devices" onClick={() => go({ name: "security" })} />
          <Row icon="📏" label="Limits" onClick={() => go({ name: "limits" })} />
        </CardBox>
      </div>

      <div className="mt-4 px-5">
        <SectionTitle>Preferences</SectionTitle>
        <CardBox className="divide-y divide-[#16294a] overflow-hidden">
          <Row icon="🔔" label="Notifications" onClick={() => go({ name: "notifications" })} />
          <Row icon="🎚" label="Notification preferences" onClick={() => go({ name: "notif-prefs" })} />
          <Row icon="⚖" label="Legal & documents" onClick={() => go({ name: "legal" })} />
        </CardBox>
      </div>

      <div className="mt-4 px-5">
        <SectionTitle>Grow with Elsewhere</SectionTitle>
        <CardBox className="p-4">
          <div className="flex items-center gap-3">
            <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-br from-[#c9a96e]/30 to-[#16294a] text-[18px] text-[#e3c88f]" aria-hidden>◆</span>
            <div className="flex-1">
              <p className="text-[13.5px] font-semibold text-[#f4efe6]">Liquidity Provider</p>
              <p className="text-[11px] leading-snug text-[#8f9bb3]">
                {me.profile.lp_onboarded
                  ? lpPositions.length > 0
                    ? `${lpPositions.length} active position${lpPositions.length > 1 ? "s" : ""} · earn from corridor usage`
                    : "Choose a pool and provide liquidity"
                  : "Put capital to work powering Elsewhere corridors"}
              </p>
            </div>
            <button onClick={() => go({ name: "lp" })} className="rounded-lg bg-[#c9a96e] px-3.5 py-2 text-[12px] font-semibold text-[#0a1628]">
              {me.profile.lp_onboarded ? "Open" : "Learn"}
            </button>
          </div>
        </CardBox>
      </div>

      <div className="mt-4 px-5">
        <SectionTitle>Support</SectionTitle>
        <CardBox className="divide-y divide-[#16294a] overflow-hidden">
          <Row icon="🎧" label="Help & support" onClick={() => go({ name: "support" })} />
        </CardBox>
      </div>

      {/* prototype controls — honest demo state switching (§79) */}
      <div className="mt-4 px-5">
        <SectionTitle>Prototype controls</SectionTitle>
        <CardBox className="divide-y divide-[#16294a] overflow-hidden">
          <div className="flex items-center justify-between px-4 py-3">
            <div>
              <p className="text-[13px] text-[#f4efe6]">Simulate system incident</p>
              <p className="text-[10.5px] text-[#8f9bb3]">Shows the incident Home banner (§79)</p>
            </div>
            <Toggle on={p.incident_mode} onChange={(v) => setIncident(v)} />
          </div>
          <div className="flex items-center justify-between px-4 py-3">
            <div>
              <p className="text-[13px] text-[#f4efe6]">Simulate restricted account</p>
              <p className="text-[10.5px] text-[#8f9bb3]">Shows the restricted Home state (§79)</p>
            </div>
            <Toggle on={p.restricted_mode} onChange={(v) => setRestricted(v)} />
          </div>
        </CardBox>
      </div>

      <div className="mt-5 px-5">
        <button onClick={logout} className="w-full rounded-xl border border-[#e05c5c]/30 py-3 text-[13px] font-semibold text-[#e05c5c]">
          Sign out
        </button>
        <p className="mt-3 text-center text-[10px] text-[#8f9bb3]/60">
          Elsewhere prototype · built from the Mobile Master Plan · server-authoritative states
        </p>
      </div>
    </div>
  );

  function toastStub() {
    toast({ title: "Personal information", desc: "Identity changes trigger verification & risk checks (§42).", kind: "info" });
  }
}

function Row({ icon, label, hint, onClick }: { icon: string; label: string; hint?: string; onClick: () => void }) {
  return (
    <button onClick={onClick} className="flex w-full items-center gap-3 px-4 py-3.5 text-left transition-colors hover:bg-[#16294a]/50">
      <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#16294a] text-[14px]" aria-hidden>{icon}</span>
      <span className="flex-1 text-[13.5px] font-medium text-[#f4efe6]">{label}</span>
      {hint && <span className="text-[11px] text-[#8f9bb3]">{hint}</span>}
      <span className="text-[#8f9bb3]">›</span>
    </button>
  );
}

function Toggle({ on, onChange }: { on: boolean; onChange: (v: boolean) => void }) {
  return (
    <button onClick={() => onChange(!on)} className={`flex h-6 w-11 items-center rounded-full p-0.5 transition-colors ${on ? "justify-end bg-[#d9a441]" : "justify-start bg-[#16294a]"}`} aria-label="toggle">
      <span className="h-5 w-5 rounded-full bg-[#0a1628] shadow" />
    </button>
  );
}

/* ============================ VERIFICATION (§43) ============================ */

export function VerificationScreen({ onBack }: { onBack: () => void }) {
  const { me, refresh, toast } = useApp();
  const [busy, setBusy] = useState(false);
  const v = me?.profile.verification ?? "not_started";

  return (
    <div className="h-full overflow-y-auto slim-scroll pb-24">
      <ScreenHeader title="Verification" onBack={onBack} />
      <div className="px-5">
        <CardBox className="p-4 text-center">
          <div className={`mx-auto flex h-16 w-16 items-center justify-center rounded-full text-[26px] ${
            v === "verified" ? "bg-[#3ecf8e]/15" : v === "in_progress" ? "bg-[#d9a441]/15" : "bg-[#16294a]"
          }`} aria-hidden>
            {v === "verified" ? "✓" : v === "in_progress" ? "●" : "🪪"}
          </div>
          <p className="mt-3 text-[16px] font-bold text-[#f4efe6]">{VERIF_META[v]?.label}</p>
          <p className="mx-auto mt-1 max-w-[260px] text-[12px] leading-relaxed text-[#8f9bb3]">
            {v === "not_started" && "Verify to unlock higher limits, cards and LP participation. Required by regulation — we keep internal compliance logic to ourselves."}
            {v === "in_progress" && "We're reviewing your documents. Most reviews complete within a few minutes — this screen updates automatically."}
            {v === "verified" && "All product limits unlocked. Thank you for keeping Elsewhere safe."}
          </p>
        </CardBox>

        <CardBox className="mt-4 divide-y divide-[#16294a] overflow-hidden">
          {[
            ["Email", "✓ verified", true],
            ["Phone", "✓ verified", true],
            ["Identity document", v === "verified" ? "✓ verified" : v === "in_progress" ? "● reviewing" : "not started", v === "verified"],
            ["Proof of address", v === "verified" ? "✓ on file" : "not required yet", v === "verified"],
          ].map(([label, status, done]) => (
            <div key={label as string} className="flex items-center justify-between px-4 py-3">
              <span className="text-[13px] text-[#f4efe6]">{label}</span>
              <span className={`text-[12px] ${done ? "text-[#3ecf8e]" : "text-[#8f9bb3]"}`}>{status}</span>
            </div>
          ))}
        </CardBox>

        {v === "not_started" && (
          <div className="mt-4">
            <PrimaryButton
              loading={busy}
              onClick={async () => {
                setBusy(true);
                try { await api.submitVerification(); toast({ title: "Documents submitted", desc: "Review usually takes a few minutes.", kind: "info" }); refresh(); }
                catch { /* ignore */ }
                setBusy(false);
              }}
            >
              Submit verification documents
            </PrimaryButton>
          </div>
        )}
      </div>
    </div>
  );
}

/* ============================ SECURITY & DEVICES (§39–41) ============================ */

export function SecurityScreen({ onBack }: { onBack: () => void }) {
  const { me, refresh, toast } = useApp();
  const [devices, setDevices] = useState<Awaited<ReturnType<typeof api.devices>>["devices"]>([]);
  const [bio, setBio] = useState(me?.security.biometrics ?? false);
  const [pass, setPass] = useState(me?.security.passcode_set ?? false);

  useEffect(() => { api.devices().then((r) => setDevices(r.devices)).catch(() => {}); }, []);

  return (
    <div className="h-full overflow-y-auto slim-scroll pb-24">
      <ScreenHeader title="Security & devices" onBack={onBack} />
      <div className="px-5">
        <CardBox className="divide-y divide-[#16294a] overflow-hidden">
          {([
            ["passcode_set", pass, "6-digit passcode", "Required for step-up verification"],
            ["biometrics", bio, "Biometric unlock", "Face or fingerprint for high-impact actions"],
          ] as const).map(([key, val, label, hint]) => (
            <div key={key} className="flex items-center justify-between px-4 py-3.5">
              <div>
                <p className="text-[13.5px] font-medium text-[#f4efe6]">{label}</p>
                <p className="text-[10.5px] text-[#8f9bb3]">{hint}</p>
              </div>
              <button
                onClick={async () => {
                  const nv = !val;
                  if (key === "biometrics") setBio(nv); else setPass(nv);
                  try { await api.patchSecurity({ [key]: nv }); refresh(); } catch { /* ignore */ }
                }}
                className={`flex h-6 w-11 items-center rounded-full p-0.5 transition-colors ${val ? "justify-end bg-[#c9a96e]" : "justify-start bg-[#16294a]"}`}
                aria-label={label}
              >
                <span className="h-5 w-5 rounded-full bg-[#0a1628] shadow" />
              </button>
            </div>
          ))}
        </CardBox>

        <div className="mt-5">
          <SectionTitle>Devices & sessions</SectionTitle>
          <CardBox className="divide-y divide-[#16294a] overflow-hidden">
            {devices.map((d) => (
              <div key={d.id} className="flex items-center gap-3 px-4 py-3.5">
                <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#16294a] text-[14px]" aria-hidden>{d.name.includes("iPhone") ? "📱" : "💻"}</span>
                <div className="flex-1">
                  <p className="text-[13px] font-medium text-[#f4efe6]">{d.name} {d.current && <span className="rounded-full bg-[#3ecf8e]/15 px-2 py-0.5 text-[9px] text-[#3ecf8e]">THIS DEVICE</span>}</p>
                  <p className="text-[10.5px] text-[#8f9bb3]">{d.platform} · {d.location} · active {timeAgo(d.last_active)}</p>
                </div>
                {!d.current && (
                  <button
                    onClick={async () => { try { await api.revokeDevice(d.id); toast({ title: "Session revoked", kind: "ok" }); setDevices((ds) => ds.filter((x) => x.id !== d.id)); } catch { /* ignore */ } }}
                    className="rounded-lg border border-[#e05c5c]/30 px-3 py-1.5 text-[11px] font-semibold text-[#e05c5c]"
                  >
                    Revoke
                  </button>
                )}
              </div>
            ))}
          </CardBox>
          <p className="mt-3 px-1 text-[11px] leading-relaxed text-[#8f9bb3]">
            New devices must verify identity before they're trusted. High-risk actions may still require
            additional step-up verification (§39.2).
          </p>
        </div>
      </div>
    </div>
  );
}

/* ============================ LIMITS (§44) ============================ */

export function LimitsScreen({ onBack }: { onBack: () => void }) {
  const { me } = useApp();
  if (!me) return null;
  return (
    <div className="h-full overflow-y-auto slim-scroll pb-24">
      <ScreenHeader title="Limits" onBack={onBack} />
      <div className="px-5">
        <CardBox className="divide-y divide-[#16294a] overflow-hidden">
          {me.limits.map((l) => {
            const pct = Math.min(100, Math.round((l.used / l.cap) * 100));
            return (
              <div key={l.id} className="px-4 py-3.5">
                <div className="flex items-center justify-between">
                  <p className="text-[13px] font-medium text-[#f4efe6]">{l.label}</p>
                  <p className="tnum text-[12px] text-[#8f9bb3]">{fmt(l.used, "USD")} / {fmt(l.cap, "USD")}</p>
                </div>
                <div className="mt-2 h-1.5 rounded-full bg-[#16294a]">
                  <div className={`h-1.5 rounded-full ${pct > 80 ? "bg-[#e05c5c]" : pct > 50 ? "bg-[#d9a441]" : "bg-[#3ecf8e]"}`} style={{ width: `${Math.max(2, pct)}%` }} />
                </div>
                <p className="mt-1.5 text-[10px] text-[#8f9bb3]">{l.resets} · current limit, may adjust with account level</p>
              </div>
            );
          })}
        </CardBox>
        <p className="mt-3 px-1 text-[11px] leading-relaxed text-[#8f9bb3]">
          Limits are dynamic where shown — “Current limit” rather than a promise. Verification level and
          country affect them (§44).
        </p>
      </div>
    </div>
  );
}

/* ============================ NOTIFICATIONS (§38, §77–78) ============================ */

const CAT_ICON: Record<string, string> = {
  money: "💰", security: "🔒", cards: "💳", payments: "🧾", lp: "◆", account: "👤", system: "⚠",
};

export function NotificationsScreen({ onBack }: { onBack: () => void }) {
  const { notifs, refresh, go } = useApp();
  return (
    <div className="h-full overflow-y-auto slim-scroll pb-24">
      <ScreenHeader title="Notifications" onBack={onBack} right={
        <button onClick={() => api.markRead().then(refresh)} className="text-[12px] font-semibold text-[#e3c88f]">Mark all read</button>
      } />
      <div className="px-5">
        {notifs.length === 0 ? (
          <EmptyState icon="🔔" title="All quiet" body="Money, security and system updates will land here." />
        ) : (
          <div className="space-y-2">
            {notifs.map((n) => (
              <CardBox key={n.id} onClick={() => { if (!n.read) api.markRead(n.id).then(refresh); if (n.txn_id) go({ name: "txn", id: n.txn_id }); }} className={`p-3.5 ${!n.read ? "border-l-2 border-l-[#c9a96e]" : "opacity-75"}`}>
                <div className="flex gap-3">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#16294a] text-[14px]" aria-hidden>{CAT_ICON[n.category] ?? "•"}</span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-baseline justify-between gap-2">
                      <p className="truncate text-[13px] font-semibold text-[#f4efe6]">{n.title}</p>
                      <span className="shrink-0 text-[10px] text-[#8f9bb3]">{timeAgo(n.created_at)}</span>
                    </div>
                    <p className="mt-0.5 text-[11.5px] leading-snug text-[#8f9bb3]">{n.body}</p>
                  </div>
                </div>
              </CardBox>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

export function NotifPrefsScreen({ onBack }: { onBack: () => void }) {
  const { refresh } = useApp();
  const [prefs, setPrefs] = useState<Record<string, Record<string, boolean>>>({});
  useEffect(() => { api.notifPrefs().then((r) => setPrefs(r.prefs)).catch(() => {}); }, []);

  const cats = ["money", "security", "cards", "payments", "lp", "account", "system"];

  const set = async (cat: string, key: string, v: boolean) => {
    setPrefs((p) => ({ ...p, [cat]: { ...p[cat], [key]: v } }));
    try { const r = await api.patchNotifPref({ category: cat, [key]: v } as { category: string }); setPrefs(r.prefs); refresh(); } catch { /* ignore */ }
  };

  return (
    <div className="h-full overflow-y-auto slim-scroll pb-24">
      <ScreenHeader title="Notification preferences" onBack={onBack} />
      <div className="px-5">
        {cats.map((cat) => (
          <div key={cat} className="mb-3">
            <SectionTitle><span className="capitalize">{cat}</span></SectionTitle>
            <CardBox className="divide-y divide-[#16294a] overflow-hidden">
              {(["push", "email", "sms"] as const).map((ch) => {
                const disabled = cat === "security" && ch === "push";
                const on = prefs[cat]?.[ch] ?? false;
                return (
                  <div key={ch} className="flex items-center justify-between px-4 py-2.5">
                    <span className="text-[13px] capitalize text-[#f4efe6]">{ch}</span>
                    <button
                      disabled={disabled}
                      onClick={() => set(cat, ch, !on)}
                      className={`flex h-5.5 w-10 items-center rounded-full p-0.5 transition-colors ${on ? "justify-end bg-[#c9a96e]" : "justify-start bg-[#16294a]"} ${disabled ? "opacity-40" : ""}`}
                      aria-label={`${ch} for ${cat}`}
                    >
                      <span className="rounded-full bg-[#0a1628] shadow" style={{ width: 18, height: 18 }} />
                    </button>
                  </div>
                );
              })}
            </CardBox>
            {cat === "security" && (
              <p className="mt-1.5 px-1 text-[10.5px] text-[#8f9bb3]">Security-critical push notifications can't be disabled (§78).</p>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

/* ============================ SUPPORT (§45–47) ============================ */

export function SupportScreen({ onBack }: { onBack: () => void }) {
  const { cases, refresh, toast, go } = useApp();
  const [topics, setTopics] = useState(SUPPORT_TOPICS);
  const [subject, setSubject] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => { api.supportTopics().then((r) => setTopics(r.topics)).catch(() => {}); }, []);

  return (
    <div className="h-full overflow-y-auto slim-scroll pb-24">
      <ScreenHeader title="Help & support" onBack={onBack} />
      <div className="px-5">
        <SectionTitle>Self-service</SectionTitle>
        <div className="space-y-2">
          {topics.map((t) => (
            <CardBox key={t.topic} className="p-4">
              <p className="text-[13px] font-semibold text-[#f4efe6]">{t.topic}</p>
              <p className="mt-1 text-[11.5px] leading-relaxed text-[#8f9bb3]">{t.self}</p>
            </CardBox>
          ))}
        </div>

        <div className="mt-5">
          <SectionTitle>Your cases</SectionTitle>
          {cases.length === 0 ? (
            <CardBox className="p-4">
              <p className="text-[12px] leading-relaxed text-[#8f9bb3]">
                No open cases. When something needs a human, open a case here — transaction context attaches
                automatically, so you never type an ID.
              </p>
            </CardBox>
          ) : (
            <div className="space-y-2">
              {cases.map((c) => (
                <CardBox key={c.id} onClick={() => go({ name: "case", id: c.id })} className="flex items-center gap-3 p-3.5">
                  <div className="flex-1">
                    <p className="text-[13px] font-semibold text-[#f4efe6]">#{c.id.slice(-6).toUpperCase()} · {c.subject}</p>
                    <p className="text-[11px] text-[#8f9bb3]">{c.status} · updated {timeAgo(c.updates[c.updates.length - 1]?.at ?? c.created_at)}</p>
                  </div>
                  <span className="text-[#8f9bb3]">›</span>
                </CardBox>
              ))}
            </div>
          )}
        </div>

        <div className="mt-5">
          <SectionTitle>Open a new case</SectionTitle>
          <CardBox className="space-y-3 p-4">
            <input
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder="Describe your issue…"
              className="h-11 w-full rounded-xl border border-[rgba(201,169,110,0.2)] bg-[#0b1830] px-3.5 text-[13px] text-[#f4efe6] outline-none placeholder:text-[#8f9bb3]/50 focus:border-[#c9a96e]"
            />
            <PrimaryButton
              disabled={!subject.trim()}
              loading={busy}
              onClick={async () => {
                setBusy(true);
                try {
                  const c = await api.openCase({ subject, category: "general" });
                  toast({ title: `Case #${c.id.slice(-6).toUpperCase()} opened`, desc: "You'll see updates here in real time.", kind: "ok" });
                  setSubject("");
                  refresh();
                } catch { /* ignore */ }
                setBusy(false);
              }}
            >
              Open support case
            </PrimaryButton>
            <p className="text-[10.5px] leading-relaxed text-[#8f9bb3]">
              We never promise a resolution time we can't support — the case screen shows exactly where it
              stands and what happens next (§47).
            </p>
          </CardBox>
        </div>
      </div>
    </div>
  );
}

export function CaseDetailScreen({ id, onBack }: { id: string; onBack: () => void }) {
  const { cases, go } = useApp();
  const c = cases.find((x) => x.id === id);
  if (!c) return <div className="h-full"><ScreenHeader title="Case" onBack={onBack} /><EmptyState icon="⌛" title="Loading…" body="Fetching case details." /></div>;
  const STATUS_META_CASE: Record<string, string> = { open: "Open", investigating: "● Investigating", resolved: "✓ Resolved", awaiting_user: "! Needs your input" };

  return (
    <div className="h-full overflow-y-auto slim-scroll pb-24">
      <ScreenHeader title={`Case #${c.id.slice(-6).toUpperCase()}`} onBack={onBack} />
      <div className="px-5">
        <p className="text-[16px] font-bold text-[#f4efe6]">{c.subject}</p>
        <span className="mt-2 inline-block rounded-full border border-[#d9a441]/40 bg-[#d9a441]/10 px-3 py-1 text-[11px] font-semibold text-[#d9a441]">
          {STATUS_META_CASE[c.status] ?? c.status}
        </span>
        {c.txn_id && (
          <CardBox onClick={() => go({ name: "txn", id: c.txn_id! })} className="mt-4 flex items-center justify-between p-3.5">
            <div>
              <p className="text-[11px] uppercase tracking-wider text-[#8f9bb3]">Attached transaction</p>
              <p className="tnum text-[12.5px] font-medium text-[#e3c88f]">{c.txn_id}</p>
            </div>
            <span className="text-[#8f9bb3]">›</span>
          </CardBox>
        )}
        <div className="mt-5">
          <SectionTitle>Updates</SectionTitle>
          <div className="space-y-3">
            {c.updates.map((u, i) => (
              <CardBox key={i} className="p-3.5">
                <div className="flex items-baseline justify-between">
                  <p className="text-[11px] font-semibold text-[#e3c88f]">{u.by}</p>
                  <p className="text-[10px] text-[#8f9bb3]">{timeAgo(u.at)}</p>
                </div>
                <p className="mt-1 text-[12.5px] leading-relaxed text-[#f4efe6]">{u.text}</p>
              </CardBox>
            ))}
          </div>
          <p className="mt-4 px-1 text-[11px] leading-relaxed text-[#8f9bb3]">
            Last update: {c.updates[c.updates.length - 1]?.text ?? "—"} · This case updates automatically as
            the investigation progresses.
          </p>
        </div>
      </div>
    </div>
  );
}

export function LegalScreen({ onBack }: { onBack: () => void }) {
  return (
    <div className="h-full overflow-y-auto slim-scroll pb-24">
      <ScreenHeader title="Legal & documents" onBack={onBack} />
      <div className="px-5">
        <CardBox className="divide-y divide-[#16294a] overflow-hidden">
          {[
            ["Terms of service", "Elsewhere Financial Technologies B.V."],
            ["Privacy notice", "How we handle your data"],
            ["Fees & rates disclosure", "All fees, before you pay them"],
            ["LP risk disclosure", "Read before providing liquidity"],
            ["Licenses & registrations", "Jurisdiction-specific"],
          ].map(([t, s]) => (
            <div key={t} className="flex items-center justify-between px-4 py-3.5">
              <div>
                <p className="text-[13.5px] font-medium text-[#f4efe6]">{t}</p>
                <p className="text-[10.5px] text-[#8f9bb3]">{s}</p>
              </div>
              <span className="text-[#8f9bb3]">›</span>
            </div>
          ))}
        </CardBox>
        <p className="mt-3 px-1 text-[10.5px] leading-relaxed text-[#8f9bb3]">
          Elsewhere is a product prototype — these documents are illustrative placeholders, not legal text.
        </p>
      </div>
    </div>
  );
}
