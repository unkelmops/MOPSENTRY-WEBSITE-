import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { Link2, ArrowDownRight, ArrowUpRight, BellRing } from "lucide-react";
import { toast } from "sonner";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { robotSettingsQuery } from "@/lib/robot-settings";
import { tradingAccountQuery } from "@/lib/trading-account";
import { saveRobotSettings } from "@/lib/robot-settings";
import { cn } from "@/lib/utils";


export const Route = createFileRoute("/_authenticated/dashboard")({
  head: () => ({ meta: [{ title: "Overview — MOPSENTRY EA" }] }),
  loader: ({ context }) =>
    Promise.all([
      context.queryClient.ensureQueryData(robotSettingsQuery),
      context.queryClient.ensureQueryData(tradingAccountQuery),
    ]),
  pendingComponent: DashboardLoading,
  component: Dashboard,
});

function DashboardLoading() {
  return (
    <div className="mx-auto w-full max-w-6xl space-y-5 pb-24" role="status" aria-live="polite">
      <div className="flex items-center gap-3 rounded-2xl border bg-card/70 p-4 text-sm text-muted-foreground">
        <span className="h-4 w-4 animate-spin rounded-full border-2 border-primary border-t-transparent" />
        Connecting to MOPSENTRY and loading your account…
      </div>
      <div className="h-24 animate-pulse rounded-2xl border bg-muted/40" />
      <div className="grid grid-cols-2 gap-3">
        <div className="h-20 animate-pulse rounded-xl border bg-muted/40" />
        <div className="h-20 animate-pulse rounded-xl border bg-muted/40" />
      </div>
      <div className="h-32 animate-pulse rounded-2xl border bg-muted/40" />
    </div>
  );
}

const money = (n: number, currency: string | null) => {
  const formatted = n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  if (!currency || !/^[A-Z]{3}$/.test(currency)) return formatted;
  try { return new Intl.NumberFormat("en-ZA", { style: "currency", currency, currencyDisplay: "symbol" }).format(n); }
  catch { return `${formatted} ${currency}`; }
};



type LiveTrade = { ticket?: number; symbol: string; side: string; lots: number; open_price: number; current_price?: number; profit?: number; sl?: number; tp?: number };
type PendingOrder = { ticket: number; symbol: string; type: string; volume: number; entry_price: number; sl?: number; tp?: number; expiration?: string };

function Dashboard() {
  const qc = useQueryClient();
  const { data: s } = useSuspenseQuery(robotSettingsQuery);
  const { data: ta } = useSuspenseQuery(tradingAccountQuery);
  const accountSnapshot = ta;
  const [breakEvenDialogOpen, setBreakEvenDialogOpen] = useState(false);
  const [breakEvenTrigger, setBreakEvenTrigger] = useState(String(s.break_even_trigger ?? 10));
  const [savedBreakEvenTrigger, setSavedBreakEvenTrigger] = useState(String(s.break_even_trigger ?? 10));
  const [displayCurrency, setDisplayCurrency] = useState("ZAR");
  const [activityTab, setActivityTab] = useState<"trades" | "orders">("trades");
  const liveTrades = (Array.isArray(ta.open_trades) ? ta.open_trades : []) as unknown as LiveTrade[];
  const pendingOrders = (Array.isArray(ta.pending_orders) ? ta.pending_orders : []) as unknown as PendingOrder[];
  useEffect(() => { const sync = () => { try { const saved = localStorage.getItem("mopsentry-currency"); if (saved && /^[A-Z]{3}$/.test(saved)) setDisplayCurrency(saved); } catch { /* optional storage */ } }; sync(); window.addEventListener("mopsentry-currency-change", sync); return () => window.removeEventListener("mopsentry-currency-change", sync); }, []);
  const [conversionRate, setConversionRate] = useState<number | null>(null);
  const accountCurrency = accountSnapshot.account_currency?.toUpperCase() ?? null;
  useEffect(() => {
    let active = true;
    const loadRate = async () => {
      if (!accountCurrency || !/^[A-Z]{3}$/.test(accountCurrency)) { setConversionRate(null); return; }
      if (accountCurrency === displayCurrency) { setConversionRate(1); return; }
      setConversionRate(null);
      try {
        const response = await fetch(`https://api.frankfurter.dev/v1/latest?base=${accountCurrency}&symbols=${displayCurrency}`);
        if (response.ok) {
          const data = await response.json();
          const rate = Number(data?.rates?.[displayCurrency]);
          if (Number.isFinite(rate) && rate > 0) { if (active) setConversionRate(rate); return; }
        }
      } catch { /* fallback below */ }
      try {
        const response = await fetch(`https://open.er-api.com/v6/latest/${accountCurrency}`);
        if (!response.ok) throw new Error("FX provider unavailable");
        const data = await response.json();
        const rate = Number(data?.rates?.[displayCurrency]);
        if (!Number.isFinite(rate) || rate <= 0) throw new Error("FX rate missing");
        if (active) setConversionRate(rate);
      } catch { if (active) setConversionRate(null); }
    };
    void loadRate();
    return () => { active = false; };
  }, [accountCurrency, displayCurrency]);
  const displayMoney = (value: number | null) => {
    if (value == null) return "—";
    if (!accountCurrency) return money(value, displayCurrency);
    if (conversionRate == null) return money(value, accountCurrency);
    return money(value * conversionRate, displayCurrency);
  };
  const breakEvenSave = useMutation({
    mutationFn: async (enabled: boolean) => {
      const trigger = Number(breakEvenTrigger);
      if (!Number.isFinite(trigger) || trigger <= 0) throw new Error("Enter a profit threshold greater than zero.");
      await saveRobotSettings({ break_even_enabled: enabled, break_even_trigger: trigger });
    },
    onSuccess: (_data, enabled) => { if (!enabled) setSavedBreakEvenTrigger(breakEvenTrigger); toast.success("Break-even settings saved."); void qc.invalidateQueries({ queryKey: robotSettingsQuery.queryKey }); },
    onError: (error: Error) => toast.error(error.message || "Could not save break-even settings."),
  });



  const lastBeat = accountSnapshot.last_heartbeat ? new Date(accountSnapshot.last_heartbeat) : null;
  const heartbeatAge = lastBeat ? Date.now() - lastBeat.getTime() : Number.POSITIVE_INFINITY;
  const fresh = Boolean(
    accountSnapshot.status === "connected" && accountSnapshot.balance != null && Number.isFinite(heartbeatAge) && heartbeatAge >= 0 && heartbeatAge < 90_000,
  );
  const balance = fresh ? Number(accountSnapshot.balance) : null;
  const openTradeCount = fresh ? Number(accountSnapshot.open_trade_count ?? 0) : null;
  const pendingOrderCount = fresh ? Number(accountSnapshot.pending_order_count ?? 0) : null;
  const connectionLabel = fresh ? "MT5 connected" : accountSnapshot.last_heartbeat ? (heartbeatAge >= 0 && heartbeatAge < 120_000 ? "Connection stale" : "Disconnected") : "Waiting for MT5 data";

  return (
    <div className="mx-auto w-full max-w-6xl space-y-4 pb-24">
      <div className={cn("flex items-center justify-between gap-3 rounded-xl border px-3 py-2.5", fresh ? "border-primary/30 bg-primary/5" : "border-border bg-card/70")}>
        <div className="flex min-w-0 items-center gap-2.5">
          <span className={cn("h-2.5 w-2.5 shrink-0 rounded-full", fresh ? "bg-profit animate-pulse-dot" : "bg-muted-foreground")} />
          <div className="min-w-0">
            <p className="text-xs font-semibold">{fresh ? "Trade account connected" : connectionLabel}</p>
            <p className="text-[11px] text-muted-foreground">Robot {s.is_running ? "running" : "stopped"}{lastBeat ? ` · Updated ${lastBeat.toLocaleTimeString()}` : ""}</p>
          </div>
        </div>
        {!fresh && <Link to="/account" className="shrink-0 text-xs font-semibold text-primary hover:underline">Connect MT5</Link>}
      </div>

      {!fresh && (
        <Link
          to="/account"
          className="flex items-center gap-3 rounded-xl border border-primary/40 bg-primary/10 p-4 text-sm"
        >
          <Link2 className="h-5 w-5 shrink-0 text-primary" />
          <span>
            <span className="font-semibold text-primary">Connect your trading account</span>
            <span className="block text-muted-foreground">
              Connect MT5 to begin receiving real account data. No sample account numbers are shown.
            </span>
          </span>
        </Link>
      )}
      <Link to="/event-trading" className="flex items-center justify-between gap-4 rounded-xl border border-cyan-300/25 bg-[#071321] p-4 text-sm shadow-[0_12px_36px_-24px_rgba(34,211,238,.6)] hover:border-cyan-200/50">
        <span><span className="block font-bold text-cyan-100">Event Trading</span><span className="mt-1 block text-xs text-slate-400">Configure a separate forecast-led event strategy without changing Trend, Scalper or NY Open.</span></span>
        <span className="shrink-0 text-xs font-black text-cyan-200">CONFIGURE →</span>
      </Link><section className="relative isolate overflow-hidden rounded-[26px] border border-cyan-300/20 bg-[#071321] shadow-[0_24px_70px_-34px_rgba(14,165,233,.7)]">
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_85%_0%,rgba(34,211,238,.18),transparent_42%),radial-gradient(ellipse_at_0%_100%,rgba(99,102,241,.13),transparent_48%)]" />
        <div className="relative flex items-center justify-between px-4 pb-2 pt-4">
          <div><p className="text-[10px] font-black uppercase tracking-[.22em] text-cyan-200/80">MOPSENTRY / LIVE FEED</p><p className="mt-1 text-base font-bold tracking-tight text-white">Execution overview</p></div>
          <span className={cn("inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1.5 text-[9px] font-extrabold tracking-wider",fresh?"border-emerald-300/25 bg-emerald-300/10 text-emerald-300":"border-slate-400/20 bg-slate-400/10 text-slate-300")}><span className={cn("h-1.5 w-1.5 rounded-full",fresh?"animate-pulse bg-emerald-300":"bg-slate-400")} />{fresh?"LIVE":"OFFLINE"}</span>
        </div>
        <div className="relative mx-4 mt-3 overflow-hidden rounded-2xl border border-white/10 bg-white/[.045] px-4 py-4">
          <div className="flex items-center justify-between gap-3"><p className="text-[9px] font-bold uppercase tracking-[.18em] text-slate-400">Account balance</p><span className="text-[9px] font-semibold text-cyan-200/70">MT5 SYNC</span></div>
          <p className="num mt-2 text-[clamp(1.65rem,7vw,2.2rem)] font-black tracking-tight text-white">{displayMoney(balance)}</p>
          <div className="mt-3 flex h-7 items-end gap-1.5 opacity-80" aria-hidden="true">{[28,46,35,62,42,75,53,88,61,72,48,94,66,82,56,76,100,70,88,59].map((height,index)=><span key={index} className="flex-1 rounded-t-sm bg-gradient-to-t from-cyan-500/35 to-cyan-200/90" style={{height: height + "%"}} />)}</div>
        </div>
        <div className="relative grid grid-cols-2 gap-2.5 p-4">
          <div className="rounded-2xl border border-sky-300/15 bg-sky-300/[.07] p-3.5"><div className="flex items-center gap-2 text-sky-200"><span className="h-2 w-2 rounded-full bg-sky-300" /><p className="text-[9px] font-bold uppercase tracking-wider">Open positions</p></div><p className="num mt-2 text-2xl font-black text-white">{openTradeCount ?? "—"}</p><p className="mt-1 text-[9px] text-slate-400">Currently active</p></div>
          <div className="rounded-2xl border border-violet-300/15 bg-violet-300/[.07] p-3.5"><div className="flex items-center gap-2 text-violet-200"><span className="h-2 w-2 rounded-full bg-violet-300" /><p className="text-[9px] font-bold uppercase tracking-wider">Pending orders</p></div><p className="num mt-2 text-2xl font-black text-white">{pendingOrderCount ?? "—"}</p><p className="mt-1 text-[9px] text-slate-400">Awaiting execution</p></div>
        </div>
        <div className="relative flex items-center justify-between border-t border-white/[.07] px-4 py-2.5 text-[9px] text-slate-400"><span>EA connection telemetry</span><span>{lastBeat ? lastBeat.toLocaleTimeString() : "Awaiting first heartbeat"}</span></div>
      </section>

      <section className="overflow-hidden rounded-2xl border border-cyan-300/20 bg-[#070b12] text-slate-100 shadow-[0_18px_50px_-32px_rgba(34,211,238,.45)]">
        <div className="flex items-center justify-between gap-3 border-b border-white/10 px-4 py-4">
          <div><p className="text-[10px] font-black uppercase tracking-[.18em] text-cyan-300">MT5 · ACCOUNT ACTIVITY</p><h2 className="mt-1 text-lg font-black">Live trades & orders</h2><p className="mt-1 text-[10px] text-slate-400">Updates automatically with your MT5 account snapshot.</p></div>
          <span className={cn("rounded-lg border px-2.5 py-1.5 text-[9px] font-black",fresh?"border-emerald-300/25 bg-emerald-300/10 text-emerald-300":"border-slate-400/20 bg-slate-400/10 text-slate-300")}>{fresh?"LIVE":"OFFLINE"}</span>
        </div>
        <div className="grid grid-cols-2 gap-2 border-b border-white/10 bg-[#090e16] p-2">
          <button type="button" onClick={()=>setActivityTab("trades")} className={cn("rounded-xl px-3 py-3 text-left transition-colors",activityTab==="trades"?"border border-cyan-300/30 bg-cyan-300/10 text-cyan-100":"border border-transparent text-slate-400 hover:bg-white/[.04]")}><span className="block text-xs font-bold">Open positions</span><span className="mt-1 block text-xl font-black">{openTradeCount ?? liveTrades.length}</span></button>
          <button type="button" onClick={()=>setActivityTab("orders")} className={cn("rounded-xl px-3 py-3 text-left transition-colors",activityTab==="orders"?"border border-violet-300/30 bg-violet-300/10 text-violet-100":"border border-transparent text-slate-400 hover:bg-white/[.04]")}><span className="block text-xs font-bold">Pending orders</span><span className="mt-1 block text-xl font-black">{pendingOrderCount ?? pendingOrders.length}</span></button>
        </div>
        {!fresh ? <div className="p-6 text-center"><p className="text-sm font-semibold text-slate-200">Waiting for a live MT5 connection</p><p className="mt-1 text-xs text-slate-400">Reconnect your EA to refresh open positions and pending orders.</p></div> : activityTab==="trades" ? (
          <div>
            <div className="grid grid-cols-[1.1fr_.6fr_.8fr_.8fr] gap-2 border-b border-sky-900/70 bg-[#0c121b] px-3 py-2 text-[8px] font-black uppercase tracking-wider text-sky-300/70"><span>Market</span><span className="text-right">Size</span><span className="text-right">Entry</span><span className="text-right">Price now</span></div>
            {liveTrades.length===0 ? <div className="p-6 text-center"><p className="text-sm font-semibold text-slate-200">{openTradeCount ? "Position details not received yet" : "No open positions"}</p><p className="mt-1 text-xs text-slate-400">{openTradeCount ? "MT5 reports open positions, but detailed trade data has not reached the website." : "Your active MT5 positions will appear here."}</p></div> : liveTrades.map((trade,index)=>{const buy=trade.side!=="SELL";const profitKnown=typeof trade.profit==="number";return <div key={trade.ticket??index} className="border-b border-white/[.07] px-3 py-3 last:border-0"><div className="grid grid-cols-[1.1fr_.6fr_.8fr_.8fr] items-center gap-2"><div className="min-w-0"><p className="truncate text-xs font-black text-white">{trade.symbol}</p><span className={cn("mt-1 inline-flex rounded px-1.5 py-0.5 text-[9px] font-black",buy?"bg-emerald-500/15 text-emerald-400":"bg-rose-500/15 text-rose-400")}>{buy?"BUY":"SELL"}</span></div><span className="text-right font-mono text-xs text-slate-200">{trade.lots}</span><span className="text-right font-mono text-xs text-slate-200">{Number.isFinite(trade.open_price)?trade.open_price.toFixed(2):"—"}</span><span className="text-right font-mono text-xs text-slate-200">{typeof trade.current_price==="number"?trade.current_price.toFixed(2):"—"}</span></div><div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-dashed border-white/10 pt-2 text-[10px]"><span className="text-slate-400">SL {typeof trade.sl==="number"?trade.sl.toFixed(2):"—"} · TP {typeof trade.tp==="number"?trade.tp.toFixed(2):"—"}</span><span className={cn("font-mono font-bold",profitKnown?(trade.profit!>=0?"text-emerald-400":"text-rose-400"):"text-slate-400")}>{profitKnown?displayMoney(trade.profit!):"P/L —"}</span></div></div>;})}
            <div className="flex items-center justify-between border-t border-white/10 bg-[#080b10] px-3 py-2 text-[9px] text-slate-400"><span>Open profit / loss</span><span className="font-mono font-bold text-slate-200">{liveTrades.some(t=>typeof t.profit==="number")?displayMoney(liveTrades.reduce((sum,t)=>sum+(typeof t.profit==="number"?t.profit:0),0)):"—"}</span></div>
          </div>
        ) : (
          <div>
            {pendingOrders.length===0 ? <div className="flex items-center gap-3 p-6 text-sm text-slate-400"><BellRing className="h-4 w-4"/>No pending orders right now.</div> : pendingOrders.map(order=><div key={order.ticket} className="border-b border-white/[.07] p-4 last:border-0"><div className="flex items-center justify-between gap-3"><p className="text-sm font-bold text-white">{order.symbol}</p><span className="rounded-md bg-violet-400/10 px-2 py-1 text-[9px] font-bold text-violet-200">{order.type.replace(/_/g," ")}</span></div><div className="mt-3 grid grid-cols-3 gap-2 text-xs"><div><p className="text-[10px] text-slate-400">Volume</p><span className="font-mono">{order.volume}</span></div><div><p className="text-[10px] text-slate-400">Entry</p><span className="font-mono">{order.entry_price.toFixed(2)}</span></div><div><p className="text-[10px] text-slate-400">Stop / Target</p><span className="font-mono">{order.sl?.toFixed(2)??"—"} / {order.tp?.toFixed(2)??"—"}</span></div></div></div>)}
          </div>
        )}
        <div className="border-t border-white/10 px-4 py-2 text-[9px] text-slate-500">MT5 is the source of truth for live account activity.</div>
      </section>

      <Button variant="outline" className="w-full justify-between rounded-xl border-cyan-400/25 bg-gradient-to-r from-cyan-500/10 to-blue-500/5 py-5" onClick={() => setBreakEvenDialogOpen(true)}><span className="flex items-center gap-2"><span className="text-cyan-300">⌁</span>Break-Even Protection</span><span className={cn("rounded-full px-3 py-1 text-[10px] font-bold",s.break_even_enabled?"bg-emerald-400/15 text-emerald-300":"bg-slate-500/15 text-slate-300")}>{s.break_even_enabled?"ON":"OFF"} · Configure</span></Button>












      <AlertDialog open={breakEvenDialogOpen} onOpenChange={setBreakEvenDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader><AlertDialogTitle>Break-Even Protection</AlertDialogTitle><AlertDialogDescription>Set your profit target and choose whether protection is on or off.</AlertDialogDescription></AlertDialogHeader>
          <label className="text-sm text-muted-foreground">Profit target · {accountCurrency ?? "account currency"}<input type="number" min="0.01" step="0.01" value={breakEvenTrigger} onChange={(event) => setBreakEvenTrigger(event.target.value)} className="mt-2 h-11 w-full rounded-lg border border-input bg-background px-3 text-sm text-foreground" /></label>
          <AlertDialogFooter><AlertDialogCancel disabled={breakEvenSave.isPending}>Cancel</AlertDialogCancel><Button disabled={breakEvenSave.isPending || !Number.isFinite(Number(breakEvenTrigger)) || Number(breakEvenTrigger)<=0} onClick={async()=>{await breakEvenSave.mutateAsync(!s.break_even_enabled);setBreakEvenDialogOpen(false);}}>{breakEvenSave.isPending?"Saving…":s.break_even_enabled?"Save & Turn Off":"Save & Turn On"}</Button></AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>


    </div>
  );
}
