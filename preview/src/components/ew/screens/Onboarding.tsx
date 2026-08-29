"use client";

/** Onboarding — §80 progressive journey: Welcome → Account → Verify → Security → Identity → Country */
import React, { useState } from "react";
import { useApp } from "@/lib/app-context";
import { api, ApiError } from "@/lib/api";
import { PrimaryButton, GhostButton, Field } from "../primitives";

const COUNTRIES = [
  { code: "NG", flag: "🇳🇬", name: "Nigeria" },
  { code: "US", flag: "🇺🇸", name: "United States" },
  { code: "GB", flag: "🇬🇧", name: "United Kingdom" },
  { code: "DE", flag: "🇩🇪", name: "Germany" },
];

export function Onboarding() {
  const { handleAuthed, completeOnboarding, toast } = useApp();
  const [step, setStep] = useState<"welcome" | "create" | "verify" | "security" | "identity" | "country">(() => {
    if (typeof window !== "undefined" && localStorage.getItem("ew_token")) return "verify";
    return "welcome";
  });
  const [mode, setMode] = useState<"signup" | "login">("signup");
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [otp, setOtp] = useState("");
  const [demoFunds, setDemoFunds] = useState(true);
  const [country, setCountry] = useState(COUNTRIES[0]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [passcodeSet, setPasscodeSet] = useState(false);
  const [bio, setBio] = useState(true);

  const submitCreate = async () => {
    setErr("");
    if (!firstName.trim() || !email.trim() || password.length < 6) {
      setErr("Enter your name, email and a password of at least 6 characters.");
      return;
    }
    setBusy(true);
    try {
      if (mode === "signup") {
        const r = await api.register({
          email, password, first_name: firstName, last_name: lastName || "—", with_demo_funds: demoFunds,
        });
        handleAuthed(r.access_token);
        setStep("verify");
      } else {
        const r = await api.login({ email, password });
        handleAuthed(r.access_token);
        completeOnboarding(); // returning users land straight inside
      }
    } catch (e) {
      setErr(e instanceof ApiError ? e.message : "Something went wrong. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  const finishSecurity = async () => {
    setBusy(true);
    try {
      await api.patchSecurity({ passcode_set: passcodeSet, biometrics: bio });
    } catch { /* non-blocking */ }
    setBusy(false);
    setStep("identity");
  };

  const submitIdentity = async () => {
    setBusy(true);
    try { await api.submitVerification(); } catch { /* ok */ }
    setBusy(false);
    setStep("country");
  };

  if (step === "welcome") {
    return (
      <div className="elsewhere-bg flex h-full flex-col justify-between px-7 pb-10 pt-16">
        <div className="ew-fade-up">
          <div className="mb-10 flex h-14 w-14 items-center justify-center rounded-2xl border border-[rgba(201,169,110,0.35)] bg-[#0f2038] text-2xl text-[#c9a96e]">
            ⇄
          </div>
          <h1 className="text-[30px] font-bold leading-[1.15] tracking-tight text-[#f4efe6]">
            One financial home.<br />
            <span className="text-[#c9a96e]">Many currencies.</span>
          </h1>
          <p className="mt-4 max-w-[280px] text-[13.5px] leading-relaxed text-[#8f9bb3]">
            Hold, receive, convert, send and spend money across countries — without needing to understand
            the complexity underneath.
          </p>
        </div>
        <div className="space-y-3">
          <PrimaryButton onClick={() => { setMode("signup"); setStep("create"); }}>Create your account</PrimaryButton>
          <GhostButton className="w-full" onClick={() => { setMode("login"); setStep("create"); }}>I already have one</GhostButton>
          <p className="pt-2 text-center text-[10.5px] leading-relaxed text-[#8f9bb3]/70">
            Interactive prototype · money is simulated · built from the Elsewhere Master Plan
          </p>
        </div>
      </div>
    );
  }

  if (step === "create") {
    return (
      <StepShell title={mode === "signup" ? "Create account" : "Welcome back"} subtitle={mode === "signup" ? "Progressive onboarding — you'll be inside in under a minute." : "Sign in to continue."}>
        <div className="space-y-4">
          {mode === "signup" && (
            <div className="grid grid-cols-2 gap-3">
              <Field label="First name" value={firstName} onChange={setFirstName} placeholder="Omer" />
              <Field label="Last name" value={lastName} onChange={setLastName} placeholder="Adeyemi" />
            </div>
          )}
          <Field label="Email" value={email} onChange={setEmail} placeholder="you@example.com" type="email" inputMode="email" />
          <Field label="Password" value={password} onChange={setPassword} placeholder="••••••••" type="password" />
          {mode === "signup" && (
            <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-[rgba(201,169,110,0.16)] bg-[#0f2038] p-3.5">
              <input type="checkbox" checked={demoFunds} onChange={(e) => setDemoFunds(e.target.checked)} className="mt-0.5 h-4 w-4 accent-[#c9a96e]" />
              <span className="text-[12px] leading-relaxed text-[#8f9bb3]">
                <span className="font-semibold text-[#e3c88f]">Explore with demo funds.</span> Seeds realistic
                history (deposits, a card spend, an FX conversion). Prototype only — clearly marked.
              </span>
            </label>
          )}
          {err && <p className="rounded-lg border border-[#e05c5c]/30 bg-[#e05c5c]/10 px-3 py-2 text-[12px] text-[#e05c5c]">{err}</p>}
          <PrimaryButton onClick={submitCreate} loading={busy} disabled={busy}>
            {mode === "signup" ? "Continue" : "Sign in"}
          </PrimaryButton>
          <button onClick={() => setStep("welcome")} className="w-full text-center text-[12px] text-[#8f9bb3]">← Back</button>
        </div>
      </StepShell>
    );
  }

  if (step === "verify") {
    return (
      <StepShell title="Verify your contact" subtitle={`We sent a 5-digit code to ${email}. Any code works in this prototype.`}>
        <div className="space-y-5">
          <div className="flex justify-center gap-2">
            {[0, 1, 2, 3, 4].map((i) => (
              <div key={i} className={`flex h-12 w-11 items-center justify-center rounded-xl border text-[20px] font-bold text-[#e3c88f] ${otp.length > i ? "border-[#c9a96e] bg-[#0f2038]" : "border-[rgba(201,169,110,0.2)] bg-[#0b1830]"}`}>
                {otp[i] ?? ""}
              </div>
            ))}
          </div>
          <Field label="Code" value={otp} onChange={(v) => setOtp(v.replace(/\D/g, "").slice(0, 5))} placeholder="41829" inputMode="numeric" />
          <div className="flex gap-2">
            <GhostButton className="flex-1" onClick={() => setOtp("41829")}>Autofill demo code</GhostButton>
          </div>
          <PrimaryButton disabled={otp.length < 5} onClick={() => setStep("security")}>Verify</PrimaryButton>
        </div>
      </StepShell>
    );
  }

  if (step === "security") {
    return (
      <StepShell title="Set your security" subtitle="Progressive security — strengthen it any time in Profile.">
        <div className="space-y-4">
          <ToggleRow title="Device binding" body="This device becomes your trusted key." defaultOn />
          <ToggleRow title="Biometric unlock" body="Face or fingerprint for high-impact actions." value={bio} onChange={setBio} />
          <ToggleRow title="6-digit passcode" body="Fallback for step-up verification." value={passcodeSet} onChange={setPasscodeSet} />
          <PrimaryButton onClick={finishSecurity} loading={busy}>Continue</PrimaryButton>
        </div>
      </StepShell>
    );
  }

  if (step === "identity") {
    return (
      <StepShell title="Identity verification" subtitle="Required by regulation. Most reviews complete in minutes.">
        <div className="space-y-4">
          <div className="flex flex-col items-center gap-3 rounded-2xl border border-dashed border-[rgba(201,169,110,0.3)] bg-[#0f2038] px-6 py-8 text-center">
            <div className="text-3xl" aria-hidden>🪪</div>
            <p className="text-[13px] font-medium text-[#f4efe6]">Photograph your document</p>
            <p className="text-[11.5px] leading-relaxed text-[#8f9bb3]">Passport or national ID. We check authenticity and match it to a selfie.</p>
            <span className="rounded-full border border-[#d9a441]/40 bg-[#d9a441]/10 px-3 py-1 text-[10.5px] text-[#d9a441]">Simulated capture in this prototype</span>
          </div>
          <PrimaryButton onClick={submitIdentity} loading={busy}>Submit documents</PrimaryButton>
          <button onClick={() => setStep("country")} className="w-full text-center text-[12px] text-[#8f9bb3]">Skip for now</button>
        </div>
      </StepShell>
    );
  }

  return (
    <StepShell title="Where do you live?" subtitle="Your country shapes available currencies, funding methods and limits.">
      <div className="space-y-3">
        {COUNTRIES.map((c) => (
          <button
            key={c.code}
            onClick={() => setCountry(c)}
            className={`flex w-full items-center gap-3 rounded-xl border px-4 py-3.5 text-left transition-colors ${country.code === c.code ? "border-[#c9a96e] bg-[#c9a96e]/10" : "border-[rgba(201,169,110,0.16)] bg-[#0f2038]"}`}
          >
            <span className="text-xl" aria-hidden>{c.flag}</span>
            <span className="flex-1 text-[14px] font-medium text-[#f4efe6]">{c.name}</span>
            {country.code === c.code && <span className="text-[#3ecf8e]">✓</span>}
          </button>
        ))}
        <PrimaryButton
          onClick={() => {
            toast({ title: `Welcome to Elsewhere, ${firstName || "friend"}`, desc: "Your accounts are ready.", kind: "ok" });
            completeOnboarding();
          }}
        >
          Enter Elsewhere
        </PrimaryButton>
      </div>
    </StepShell>
  );
}

function StepShell({ title, subtitle, children }: { title: string; subtitle?: string; children: React.ReactNode }) {
  return (
    <div className="elsewhere-bg h-full overflow-y-auto slim-scroll px-6 pb-8 pt-14">
      <div className="ew-fade-up">
        <h1 className="text-[24px] font-bold tracking-tight text-[#f4efe6]">{title}</h1>
        {subtitle && <p className="mt-2 text-[13px] leading-relaxed text-[#8f9bb3]">{subtitle}</p>}
        <div className="mt-7">{children}</div>
      </div>
    </div>
  );
}

function ToggleRow({ title, body, defaultOn, value, onChange }: { title: string; body: string; defaultOn?: boolean; value?: boolean; onChange?: (v: boolean) => void }) {
  const [on, setOn] = useState(defaultOn ?? false);
  const v = value ?? on;
  const set = (nv: boolean) => { if (onChange) onChange(nv); else setOn(nv); };
  return (
    <button onClick={() => set(!v)} className="flex w-full items-center gap-3 rounded-xl border border-[rgba(201,169,110,0.16)] bg-[#0f2038] p-3.5 text-left">
      <div className="flex-1">
        <p className="text-[13.5px] font-medium text-[#f4efe6]">{title}</p>
        <p className="mt-0.5 text-[11.5px] text-[#8f9bb3]">{body}</p>
      </div>
      <span className={`flex h-6 w-11 items-center rounded-full p-0.5 transition-colors ${v ? "justify-end bg-[#c9a96e]" : "justify-start bg-[#16294a]"}`}>
        <span className="h-5 w-5 rounded-full bg-[#0a1628] shadow" />
      </span>
    </button>
  );
}
