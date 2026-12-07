import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Activity, AlertCircle, AlertTriangle, Bot, ChevronUp, Clock3, Minimize2, RefreshCw, X } from "lucide-react";
import { apiRequest } from "@/lib/mopsentry-api";

type EALog = {
  event_id: string;
  severity: "INFO" | "WARN" | "ERROR";
  code: string;
  symbol?: string;
  strategy?: string;
  message: string;
  created_at: string;
};

function timeLabel(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString();
}

export function FloatingEALogs() {
  const [open, setOpen] = useState(false);
  const [minimized, setMinimized] = useState(false);
  const { data, isLoading, isError, error, refetch, isFetching } = useQuery({
    queryKey: ["mopsentry-ea-diagnostic-logs"],
    queryFn: () => apiRequest<{ logs: EALog[] }>("/api/ea/logs"),
    enabled: open && !minimized,
    refetchInterval: open && !minimized ? 15000 : false,
    staleTime: 10000,
  });
  const logs = data?.logs ?? [];
  const launch = () => { setOpen(true); setMinimized(false); };
  const buttonClass = "fixed bottom-24 left-4 z-[60] inline-flex items-center gap-2 rounded-full border border-violet-300/40 bg-slate-950/95 px-3 py-2.5 text-[11px] font-bold text-violet-100 shadow-[0_0_20px_-8px_rgba(167,139,250,.8)] backdrop-blur-xl transition hover:border-violet-200";
  if (!open || minimized) return (
    <button type="button" onClick={launch} className={buttonClass} aria-label="Open EA logs">
      <Activity className="h-3.5 w-3.5" /> EA LOGS {minimized && <ChevronUp className="h-3 w-3" />}
    </button>
  );
  return (
    <section aria-label="MOPSENTRY EA logs" className="fixed bottom-24 left-4 z-[60] flex max-h-[68dvh] w-[min(92vw,380px)] flex-col overflow-hidden rounded-2xl border border-violet-300/30 bg-slate-950/[.98] text-slate-100 shadow-[0_0_36px_-12px_rgba(167,139,250,.55)] backdrop-blur-2xl">
      <header className="flex items-center justify-between border-b border-white/10 px-3.5 py-3">
        <div className="flex items-center gap-2"><Bot className="h-4 w-4 text-violet-300" /><div><p className="text-[11px] font-black tracking-wide">EA DIAGNOSTIC LOGS</p><p className="text-[9px] text-slate-400">Actual events from your MT5 EA · refreshes every 15 sec</p></div></div>
        <div className="flex gap-1">
          <button type="button" onClick={() => void refetch()} aria-label="Refresh EA logs" className="rounded p-1.5 text-slate-400 hover:bg-white/10"><RefreshCw className={`h-3.5 w-3.5 ${isFetching ? "animate-spin" : ""}`} /></button>
          <button type="button" onClick={() => setMinimized(true)} aria-label="Minimise EA logs" className="rounded p-1.5 text-slate-400 hover:bg-white/10"><Minimize2 className="h-3.5 w-3.5" /></button>
          <button type="button" onClick={() => setOpen(false)} aria-label="Close EA logs" className="rounded p-1.5 text-slate-400 hover:bg-white/10"><X className="h-3.5 w-3.5" /></button>
        </div>
      </header>
      <div className="min-h-0 flex-1 space-y-2 overflow-y-auto overscroll-contain p-3">
        {isLoading ? <p className="py-8 text-center text-xs text-slate-400">Loading EA logs…</p> :
          isError ? <div className="rounded-xl border border-rose-400/20 bg-rose-400/10 p-3 text-xs text-rose-200"><AlertCircle className="mb-2 h-4 w-4" />Could not load EA logs. {error instanceof Error ? error.message : "Please try again."}</div> :
          logs.length === 0 ? <div className="rounded-xl border border-white/10 bg-white/[.03] p-4 text-center"><Clock3 className="mx-auto mb-2 h-5 w-5 text-slate-500" /><p className="text-xs font-semibold text-slate-200">No EA events received yet</p><p className="mt-1 text-[10px] leading-5 text-slate-400">Install and connect the EA version with diagnostic reporting enabled. New events will appear here when the EA evaluates setups or blocks/rejects an order.</p></div> :
          logs.map(log => <article key={log.event_id} className="rounded-xl border border-white/[.08] bg-white/[.035] p-3">
            <div className="flex flex-wrap items-center gap-2">
              {log.severity === "ERROR" ? <AlertCircle className="h-3.5 w-3.5 text-rose-300" /> : log.severity === "WARN" ? <AlertTriangle className="h-3.5 w-3.5 text-amber-300" /> : <Activity className="h-3.5 w-3.5 text-cyan-300" />}
              <span className={`rounded px-1.5 py-0.5 text-[9px] font-black ${log.severity === "ERROR" ? "bg-rose-400/15 text-rose-200" : log.severity === "WARN" ? "bg-amber-400/15 text-amber-200" : "bg-cyan-400/10 text-cyan-200"}`}>{log.severity}</span>
              <span className="text-[9px] font-bold tracking-wide text-slate-300">{log.code.replaceAll("_", " ")}</span>
              <span className="ml-auto text-[9px] text-slate-500">{timeLabel(log.created_at)}</span>
            </div>
            <p className="mt-2 text-xs leading-5 text-slate-100">{log.message}</p>
            <p className="mt-1 text-[9px] uppercase tracking-wide text-slate-500">{[log.symbol, log.strategy?.replaceAll("_", " ")].filter(Boolean).join(" · ") || "MT5 EA"}</p>
          </article>)
        }
      </div>
      <footer className="border-t border-white/10 px-3 py-2 text-[9px] text-slate-500">Showing up to 60 recent EA events. Routine heartbeats are not stored.</footer>
    </section>
  );
}
