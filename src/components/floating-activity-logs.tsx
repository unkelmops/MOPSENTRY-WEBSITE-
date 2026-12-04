import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Activity, AlertCircle, CheckCircle2, ChevronDown, ChevronUp, Minimize2, X } from "lucide-react";
import { apiRequest } from "@/lib/mopsentry-api";
import { cn } from "@/lib/utils";

type ActivityEvent = { id: string; event_type: string; status: string; message: string; created_at: string };

export function FloatingActivityLogs() {
  const [open, setOpen] = useState(false);
  const [minimized, setMinimized] = useState(false);

  useEffect(() => {
    const show = () => { setOpen(true); setMinimized(false); };
    window.addEventListener("mopsentry-open-logs", show);
    return () => window.removeEventListener("mopsentry-open-logs", show);
  }, []);

  const { data: events = [], isLoading, isError, dataUpdatedAt } = useQuery({
    queryKey: ["mopsentry-activity-log"],
    queryFn: async () => {
      const result = await apiRequest<{ events: ActivityEvent[] }>("/api/activity");
      return result.events.slice(0, 20);
    },
    enabled: open && !minimized,
    refetchInterval: open && !minimized ? 10000 : false,
    staleTime: 5000,
  });

  const launcher = (
    <button
      type="button"
      onClick={() => { setOpen(true); setMinimized(false); }}
      className="fixed bottom-24 right-4 z-[60] inline-flex items-center gap-2 rounded-full border border-cyan-300/40 bg-slate-950/95 px-4 py-3 text-xs font-bold text-cyan-100 shadow-[0_0_28px_-8px_rgba(34,211,238,.8)] backdrop-blur-xl transition hover:border-cyan-200 hover:bg-slate-900"
      aria-label="Open MOPSENTRY activity logs"
    >
      <Activity className="h-4 w-4" /> MOPSENTRY LOGS
      {events.some((event) => event.status === "failed") && <span className="h-2 w-2 rounded-full bg-rose-400" />}
    </button>
  );

  if (!open) return launcher;
  if (minimized) {
    return (
      <button
        type="button"
        onClick={() => setMinimized(false)}
        className="fixed bottom-24 right-4 z-[60] inline-flex items-center gap-2 rounded-full border border-cyan-300/40 bg-slate-950/95 px-4 py-3 text-xs font-bold text-cyan-100 shadow-[0_0_28px_-8px_rgba(34,211,238,.8)] backdrop-blur-xl"
      >
        <Activity className="h-4 w-4" /> LOGS <ChevronUp className="h-3.5 w-3.5" />
      </button>
    );
  }

  return (
    <section
      aria-label="MOPSENTRY floating activity logs"
      className="fixed bottom-24 right-4 z-[60] flex max-h-[min(70vh,560px)] w-[min(92vw,390px)] flex-col overflow-hidden rounded-2xl border border-cyan-300/30 bg-slate-950/95 text-slate-100 shadow-[0_0_45px_-12px_rgba(34,211,238,.65)] backdrop-blur-2xl"
    >
      <header className="flex items-center justify-between border-b border-cyan-300/15 bg-gradient-to-r from-cyan-400/10 to-blue-500/10 px-4 py-3">
        <div className="flex items-center gap-2">
          <span className="grid h-8 w-8 place-items-center rounded-lg border border-cyan-300/25 bg-cyan-300/10 text-cyan-200"><Activity className="h-4 w-4" /></span>
          <div><p className="text-xs font-black tracking-wide">MOPSENTRY LOGS</p><p className="text-[9px] uppercase tracking-wider text-slate-400">Live activity · refreshes every 10 sec</p></div>
        </div>
        <div className="flex items-center gap-1">
          <button type="button" onClick={() => setMinimized(true)} aria-label="Minimise logs" className="rounded-lg p-2 text-slate-400 hover:bg-white/10 hover:text-white"><Minimize2 className="h-4 w-4" /></button>
          <button type="button" onClick={() => setOpen(false)} aria-label="Close logs" className="rounded-lg p-2 text-slate-400 hover:bg-white/10 hover:text-white"><X className="h-4 w-4" /></button>
        </div>
      </header>
      <div className="flex items-center justify-between border-b border-white/5 px-4 py-2 text-[10px] text-slate-400">
        <span>{events.length} recent events</span>
        <span>{dataUpdatedAt ? "Updated " + new Date(dataUpdatedAt).toLocaleTimeString() : "Waiting for activity"}</span>
      </div>
      <div className="min-h-28 space-y-2 overflow-y-auto p-3">
        {isLoading && <p className="py-5 text-center text-xs text-slate-400">Loading activity…</p>}
        {isError && <p className="flex items-center gap-2 rounded-lg border border-rose-400/20 bg-rose-400/5 p-3 text-xs text-rose-200"><AlertCircle className="h-4 w-4 shrink-0" />Could not load activity. It will retry automatically.</p>}
        {!isLoading && !isError && events.length === 0 && <p className="py-6 text-center text-xs text-slate-400">No activity recorded yet. EA trade events will appear here when the EA/backend sends them.</p>}
        {events.map((event) => (
          <article key={event.id} className="flex items-start gap-2.5 rounded-xl border border-white/[0.07] bg-white/[0.025] p-3">
            <span className={cn("mt-0.5 shrink-0", event.status === "failed" ? "text-rose-300" : event.status === "acknowledged" || event.status === "saved" ? "text-emerald-300" : event.status === "queued" ? "text-amber-300" : "text-cyan-300")}>
              {event.status === "failed" ? <AlertCircle className="h-4 w-4" /> : <CheckCircle2 className="h-4 w-4" />}
            </span>
            <div className="min-w-0 flex-1">
              <p className="break-words text-xs font-semibold leading-relaxed">{event.message}</p>
              <p className="mt-1 text-[9px] uppercase tracking-wider text-slate-400">{event.event_type.replaceAll("_", " ")} · {event.status.replaceAll("_", " ")}</p>
              <p className="mt-0.5 text-[9px] text-slate-500">{new Date(event.created_at).toLocaleString()}</p>
            </div>
          </article>
        ))}
      </div>
      <footer className="border-t border-white/5 px-4 py-2 text-[9px] text-slate-500">Closing this panel does not stop the EA.</footer>
    </section>
  );
}
