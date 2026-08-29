"use client";

import { useSyncExternalStore } from "react";
import { AppProvider } from "@/lib/app-context";
import { PhoneApp } from "@/components/ew/PhoneApp";
import { DesktopPanel } from "@/components/ew/DesktopPanel";

const emptySubscribe = () => () => {};

/** Hydration-safe mounted check. */
function useMounted(): boolean {
  return useSyncExternalStore(emptySubscribe, () => true, () => false);
}

/** Hydration-safe media query. */
function useMedia(query: string): boolean {
  return useSyncExternalStore(
    (cb) => {
      const m = window.matchMedia(query);
      m.addEventListener("change", cb);
      return () => m.removeEventListener("change", cb);
    },
    () => window.matchMedia(query).matches,
    () => false
  );
}

function HydrationGate({ children }: { children: React.ReactNode }) {
  const mounted = useMounted();
  if (!mounted) {
    return (
      <div className="elsewhere-bg flex h-screen items-center justify-center">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-[#c9a96e]/30 border-t-[#c9a96e]" />
      </div>
    );
  }
  return <>{children}</>;
}

function Workspace() {
  const isDesktop = useMedia("(min-width: 1024px)");

  if (!isDesktop) {
    /* Mobile: the phone app IS the viewport */
    return (
      <div className="elsewhere-bg h-screen w-full">
        <PhoneApp />
      </div>
    );
  }

  /* Desktop: product story + live phone side by side */
  return (
    <div className="elsewhere-bg min-h-screen">
      <div className="flex min-h-screen items-center justify-center gap-14 px-10">
        <DesktopPanel />
        <PhoneStage />
      </div>
    </div>
  );
}

function PhoneStage() {
  return (
    <div className="relative">
      {/* glow */}
      <div className="pointer-events-none absolute -inset-10 rounded-[80px] bg-[#c9a96e]/5 blur-3xl" />
      <div className="relative h-[812px] w-[380px] overflow-hidden rounded-[54px] border-[10px] border-[#1a2436] bg-[#0a1628] shadow-[0_40px_120px_rgba(0,0,0,0.6)]">
        {/* notch */}
        <div className="absolute left-1/2 top-0 z-40 h-7 w-40 -translate-x-1/2 rounded-b-2xl bg-[#1a2436]" />
        <div className="h-full w-full overflow-hidden">
          <PhoneApp />
        </div>
      </div>
      <p className="mt-4 text-center text-[10.5px] tracking-wide text-[#8f9bb3]/70">
        Live client — every action hits the real FastAPI backend
      </p>
    </div>
  );
}

export default function Page() {
  return (
    <AppProvider>
      <HydrationGate>
        <Workspace />
      </HydrationGate>
    </AppProvider>
  );
}
