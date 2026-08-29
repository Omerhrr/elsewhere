"use client";

/** Phone shell: bottom nav (§5 IA), screen router, toasts. Desktop panel companion. */
import React from "react";
import { useApp, Route } from "@/lib/app-context";
import { ToastStack } from "./primitives";
import { Onboarding } from "./screens/Onboarding";
import { HomeScreen, AccountScreen } from "./screens/Home";
import { SendFlow } from "./screens/SendFlow";
import { ConvertFlow, ReceiveFlow, AddMoneyFlow, WithdrawFlow } from "./screens/MoneyFlows";
import { ActivityScreen, TxnDetailScreen, RecipientsScreen, SearchScreen } from "./screens/Activity";
import { CardsScreen, CardNewScreen, CardDetailScreen } from "./screens/Cards";
import { MerchantScreen } from "./screens/Merchant";
import {
  ProfileScreen, VerificationScreen, SecurityScreen, NotificationsScreen, NotifPrefsScreen,
  LimitsScreen, SupportScreen, CaseDetailScreen, LegalScreen,
} from "./screens/Profile";
import {
  LPEntryScreen, LPOnboardingScreen, LPPoolsScreen, LPDepositScreen, LPPositionScreen, LPWithdrawScreen,
} from "./screens/LP";

const TABS = [
  { id: "home", label: "Home", icon: "⌂" },
  { id: "payments", label: "Payments", icon: "⇄" },
  { id: "cards", label: "Cards", icon: "▣" },
  { id: "activity", label: "Activity", icon: "≡" },
  { id: "profile", label: "Profile", icon: "◉" },
] as const;

export function PhoneApp() {
  const { authed, loading, obDone, tab, stack, toasts } = useApp();

  if (loading) {
    return (
      <div className="elsewhere-bg flex h-full items-center justify-center">
        <div className="text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border border-[rgba(201,169,110,0.35)] bg-[#0f2038] text-2xl text-[#c9a96e]">⇄</div>
          <p className="mt-4 text-[12px] tracking-wide text-[#8f9bb3]">Connecting to Elsewhere…</p>
        </div>
      </div>
    );
  }

  if (!authed || !obDone) {
    return (
      <div className="relative h-full">
        <Onboarding />
        <ToastStack toasts={toasts} />
      </div>
    );
  }

  return (
    <div className="relative flex h-full flex-col bg-[#0a1628]">
      <div className="relative flex-1 overflow-hidden">
        <TabContent tab={tab} stack={stack} />
      </div>
      <BottomNav />
      <ToastStack toasts={toasts} />
    </div>
  );
}

function TabContent({ tab, stack }: { tab: string; stack: Route[] }) {
  const current = stack[stack.length - 1];
  if (current) return <StackScreen route={current} />;
  switch (tab) {
    case "home": return <HomeScreen />;
    case "payments": return <PaymentsTab />;
    case "cards": return <CardsScreen />;
    case "activity": return <ActivityScreen />;
    case "profile": return <ProfileScreen />;
    default: return <HomeScreen />;
  }
}

function StackScreen({ route }: { route: Route }) {
  const { back, resetToTab } = useApp();
  switch (route.name) {
    case "account": return <AccountScreen currency={route.currency} onBack={back} />;
    case "send": return <SendFlow />;
    case "receive": return <ReceiveFlow />;
    case "convert": return <ConvertFlow />;
    case "add-money": return <AddMoneyFlow />;
    case "withdraw": return <WithdrawFlow />;
    case "recipients": return <RecipientsScreen />;
    case "activity": return <ActivityScreen initialFilter={route.filter} />;
    case "txn": return <TxnDetailScreen id={route.id} onBack={back} />;
    case "search": return <SearchScreen />;
    case "card-new": return <CardNewScreen kind={route.kind} onBack={back} />;
    case "card": return <CardDetailScreen id={route.id} onBack={back} />;
    case "merchant": return <MerchantScreen />;
    case "verification": return <VerificationScreen onBack={back} />;
    case "security": return <SecurityScreen onBack={back} />;
    case "notifications": return <NotificationsScreen onBack={back} />;
    case "notif-prefs": return <NotifPrefsScreen onBack={back} />;
    case "limits": return <LimitsScreen onBack={back} />;
    case "support": return <SupportScreen onBack={back} />;
    case "case": return <CaseDetailScreen id={route.id} onBack={back} />;
    case "legal": return <LegalScreen onBack={back} />;
    case "lp": return <LPEntryScreen />;
    case "lp-onboarding": return <LPOnboardingScreen />;
    case "lp-pools": return <LPPoolsScreen />;
    case "lp-deposit": return <LPDepositScreen poolId={route.poolId} onBack={back} />;
    case "lp-position": return <LPPositionScreen positionId={route.positionId} onBack={back} />;
    case "lp-withdraw": return <LPWithdrawScreen positionId={route.positionId} onBack={back} />;
    default:
      resetToTab();
      return <HomeScreen />;
  }
}

function PaymentsTab() {
  const { go } = useApp();
  const actions = [
    { icon: "↑", label: "Send", desc: "To Elsewhere users or any bank", go: () => go({ name: "send" }) },
    { icon: "↓", label: "Receive", desc: "Account details & requests", go: () => go({ name: "receive" }) },
    { icon: "⇄", label: "Convert", desc: "Live quotes, guaranteed 60s", go: () => go({ name: "convert" }) },
    { icon: "▣", label: "Pay merchant", desc: "QR & payment links", go: () => go({ name: "merchant" }) },
    { icon: "＋", label: "Add money", desc: "Bank, card, local rails", go: () => go({ name: "add-money" }) },
    { icon: "−", label: "Withdraw", desc: "Payout to your bank", go: () => go({ name: "withdraw" }) },
    { icon: "☰", label: "Recipients", desc: "Saved & external", go: () => go({ name: "recipients" }) },
  ];
  return (
    <div className="h-full overflow-y-auto slim-scroll pb-24">
      <div className="px-5 pt-6">
        <h1 className="text-[22px] font-bold tracking-tight text-[#f4efe6]">Payments</h1>
        <p className="mt-1 text-[12px] text-[#8f9bb3]">Everything money can do, in one place.</p>
      </div>
      <div className="mt-5 grid grid-cols-2 gap-2 px-5">
        {actions.map((a) => (
          <button key={a.label} onClick={a.go} className="rounded-2xl border border-[rgba(201,169,110,0.14)] bg-[#0f2038] p-4 text-left transition-colors hover:border-[rgba(201,169,110,0.4)]">
            <span className="text-[18px] text-[#c9a96e]" aria-hidden>{a.icon}</span>
            <p className="mt-2 text-[13.5px] font-semibold text-[#f4efe6]">{a.label}</p>
            <p className="text-[10.5px] leading-snug text-[#8f9bb3]">{a.desc}</p>
          </button>
        ))}
      </div>
    </div>
  );
}

function BottomNav() {
  const { tab, setTab } = useApp();
  return (
    <nav className="z-30 flex h-[62px] shrink-0 items-stretch border-t border-[rgba(201,169,110,0.14)] bg-[#0a1628]/95 pb-[env(safe-area-inset-bottom)] backdrop-blur" role="navigation" aria-label="Main navigation">
      {TABS.map((t) => {
        const active = tab === t.id;
        return (
          <button
            key={t.id}
            onClick={() => setTab(t.id)}
            aria-current={active ? "page" : undefined}
            className="flex flex-1 flex-col items-center justify-center gap-0.5"
          >
            <span className={`text-[17px] ${active ? "text-[#c9a96e]" : "text-[#8f9bb3]"}`} aria-hidden>{t.icon}</span>
            <span className={`text-[9.5px] font-medium ${active ? "text-[#e3c88f]" : "text-[#8f9bb3]"}`}>{t.label}</span>
          </button>
        );
      })}
    </nav>
  );
}
