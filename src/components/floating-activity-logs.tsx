import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Activity, Bot, ChevronUp, Circle, Minimize2, X } from "lucide-react";
import { apiRequest } from "@/lib/mopsentry-api";

type AccountSnapshot = {
  account: null | {
    status?: string | null;
    ea_state?: string | null;
    balance?: number | string | null;
    equity?: number | string | null;
    account_currency?: string | null;
    open_trade_count?: number | null;
    pending_order_count?: number | null;
    last_heartbeat?: string | null;
    ea_version?: string | null;
  };
  access_enabled: boolean;
};
type RobotSnapshot = {
  settings: {
    is_running?: boolean;
    maintenance_mode?: boolean;
    strategy?: string;
    instruments?: string[];
    symbol?: string;
  };
};

function money(value: number | string | null | undefined, currency?: string | null) {
  if (value === null || value === undefined || value === "") return "—";
  const number = Number(value);
  if (!Number.isFinite(number)) return String(value);
  return new Intl.NumberFormat(undefined, { style: "currency", currency: currency || "USD", maximumFractionDigits: 2 }).format(number);
}

export function FloatingActivityLogs() {
  const [open, setOpen] = useState(false);
  const [minimized, setMinimized] = useState(false);

  useEffect(() => {
    const show = () => { setOpen(true); setMinimized(false); };
    window.addEventListener("mopsentry-open-logs", show);
    return () => window.removeEventListener("mopsentry-open-logs", show);
  }, []);

  const { data: accountData, isLoading: accountLoading, isError: accountError } = useQuery({
    queryKey: ["mopsentry-ai-monitor-account"],
    queryFn: () => apiRequest<AccountSnapshot>("/api/account"),
    enabled: open && !minimized,
    refetchInterval: open && !minimized ? 15000 : false,
    staleTime: 10000,
  });
  const { data: robotData, isLoading: settingsLoading } = useQuery({
    queryKey: ["mopsentry-ai-monitor-settings"],
    queryFn: () => apiRequest<RobotSnapshot>("/api/settings"),
    enabled: open && !minimized,
    refetchInterval: open && !minimized ? 15000 : false,
    staleTime: 10000,
  });

  const account = accountData?.account;
  const settings = robotData?.settings;
  const running = Boolean(settings?.is_running) && !settings?.maintenance_mode && Boolean(accountData?.access_enabled);
  const connected = Boolean(account?.last_heartbeat) && (Date.now() - new Date(account.last_heartbeat).getTime() < 60000);
  const strategy = (settings?.strategy || "—").replaceAll("_", " ");
  const symbols = settings?.instruments?.join(", ") || settings?.symbol || "—";
  const statusText = running ? "AI ACTIVE" : settings?.maintenance_mode ? "MAINTENANCE" : "TRADING OFF";

  const launcher = (
    <button type="button" onClick={() => { setOpen(true); setMinimized(false); }}
      className="fixed bottom-24 right-4 z-[60] inline-flex items-center gap-2 rounded-full border border-cyan-300/40 bg-slate-950/95 px-3 py-2.5 text-[11px] font-bold text-cyan-100 shadow-[0_0_20px_-8px_rgba(34,211,238,.8)] backdrop-blur-xl transition hover:border-cyan-200"
      aria-label="Open MOPSENTRY AI status">
      <span className="relative flex h-2 w-2"><span className={`absolute inline-flex h-full w-full rounded-full opacity-60 ${running ? "animate-ping bg-emerald-400" : "bg-slate-400"}`} /><span className={`relative inline-flex h-2 w-2 rounded-full ${running ? "bg-emerald-400" : "bg-slate-400"}`} /></span>
      <Bot className="h-3.5 w-3.5" /> AI STATUS
    </button>
  );

  if (!open || minimized) {
    if (minimized) return <button type="button" onClick={() => setMinimized(false)} className="fixed bottom-24 right-4 z-[60] inline-flex items-center gap-2 rounded-full border border-cyan-300/40 bg-slate-950/95 px-3 py-2.5 text-[11px] font-bold text-cyan-100 shadow-lg"><Bot className="h-3.5 w-3.5" /> AI STATUS <ChevronUp className="h-3 w-3" /></button>;
    return launcher;
  }

  return (
    <section aria-label="MOPSENTRY AI status monitor" className="fixed bottom-24 right-4 z-[60] w-[min(88vw,280px)] overflow-hidden rounded-xl border border-cyan-300/30 bg-slate-950/95 text-slate-100 shadow-[0_0_32px_-12px_rgba(34,211,238,.6)] backdrop-blur-2xl">
      <header className="flex items-center justify-between border-b border-white/10 px-3 py-2.5">
        <div className="flex items-center gap-2"><Bot className="h-4 w-4 text-cyan-300" /><div><p className="text-[11px] font-black tracking-wide">MOPSENTRY AI</p><p className="text-[9px] text-slate-400">Live robot monitor · 15 sec</p></div></div>
        <div className="flex gap-1"><button type="button" onClick={() => setMinimized(true)} aria-label="Minimise monitor" className="rounded p-1.5 text-slate-400 hover:bg-white/10"><Minimize2 className="h-3.5 w-3.5" /></button><button type="button" onClick={() => setOpen(false)} aria-label="Close monitor" className="rounded p-1.5 text-slate-400 hover:bg-white/10"><X className="h-3.5 w-3.5" /></button></div>
      </header>
      <div className="space-y-2.5 p-3">
        <div className="flex items-center justify-between rounded-lg bg-white/[0.05] px-2.5 py-2">
          <div><p className="text-[9px] uppercase tracking-wider text-slate-400">Current state</p><p className="mt-0.5 text-xs font-bold">{accountLoading || settingsLoading ? "Checking…" : accountError ? "STATUS UNAVAILABLE" : statusText}</p></div>
          <span className={`rounded-full px-2 py-1 text-[9px] font-bold ${running ? "bg-emerald-400/15 text-emerald-300" : "bg-amber-400/15 text-amber-200"}`}>{running ? "ON" : "OFF"}</span>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <div className="rounded-lg border border-white/[0.07] p-2"><p className="text-[9px] text-slate-400">Connection</p><p className="mt-1 flex items-center gap-1.5 text-[11px] font-semibold"><Circle className={`h-2 w-2 fill-current ${connected ? "text-emerald-400" : "text-rose-400"}`} />{connected ? "Connected" : "Offline"}</p></div>
          <div className="rounded-lg border border-white/[0.07] p-2"><p className="text-[9px] text-slate-400">Strategy</p><p className="mt-1 truncate text-[11px] font-semibold capitalize">{strategy}</p></div>
          <div className="rounded-lg border border-white/[0.07] p-2"><p className="text-[9px] text-slate-400">Balance</p><p className="mt-1 text-[11px] font-semibold">{money(account?.balance, account?.account_currency)}</p></div>
          <div className="rounded-lg border border-white/[0.07] p-2"><p className="text-[9px] text-slate-400">Equity</p><p className="mt-1 text-[11px] font-semibold">{money(account?.equity, account?.account_currency)}</p></div>
          <div className="rounded-lg border border-white/[0.07] p-2"><p className="text-[9px] text-slate-400">Open trades</p><p className="mt-1 text-[11px] font-semibold">{account?.open_trade_count ?? "—"}</p></div>
          <div className="rounded-lg border border-white/[0.07] p-2"><p className="text-[9px] text-slate-400">Pending orders</p><p className="mt-1 text-[11px] font-semibold">{account?.pending_order_count ?? "—"}</p></div>
        </div>
        <div className="rounded-lg border border-white/[0.07] px-2.5 py-2"><p className="text-[9px] text-slate-400">Selected instruments</p><p className="mt-1 truncate text-[10px] font-semibold">{symbols}</p></div>
        {!accountData?.access_enabled && <p className="rounded-lg bg-rose-400/10 px-2.5 py-2 text-[10px] text-rose-200">App Access is disabled. The EA will receive Trading OFF until access is enabled.</p>}
        <p className="text-[9px] leading-relaxed text-slate-500">This monitor reads existing account and robot settings. It does not create heartbeat or activity records.</p>
      </div>
    </section>
  );
}
