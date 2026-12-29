import { createFileRoute, redirect } from "@tanstack/react-router";
import { igniteApp } from "@/lib/ignite";
import { useMutation, useQuery, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import {
  Activity, Check, ChevronRight, Cpu, Gauge, Layers3, Power,
  Radio, SlidersHorizontal, Sparkles, Target,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { ALL_PAIRS } from "@/lib/demo-data";
import { robotSettingsQuery, saveRobotSettings, type RobotSettings } from "@/lib/robot-settings";
import { appAccessQuery } from "@/lib/app-access";
import { tradingAccountQuery } from "@/lib/trading-account";
import { cn } from "@/lib/utils";
import { HIGHER_TIMEFRAMES, TIMEFRAMES } from "@/lib/robot-options";
import { apiRequest } from "@/lib/mopsentry-api";
import { recordActivity } from "@/lib/activity-log";
import MopsentryLogo from "@/assets/logo-mopsentry-a-clean.png";

export const Route = createFileRoute("/_authenticated/control")({
  head: () => ({ meta: [{ title: "Robot control — MOPSENTRY EA" }] }),
  loader: ({ context }) => context.queryClient.ensureQueryData(robotSettingsQuery),
  beforeLoad: () => { throw redirect({ to: "/dashboard" }); },
  component: () => null,
});

const pairLabels: Record<string, string> = {
  XAUUSD: "XAUUSD · Gold",
  US30: "US30 · Dow Jones",
  NAS100: "NAS100 / US100 · Nasdaq 100",
  BTCUSD: "BTCUSD · Bitcoin",
  GER30: "GER30 · German 30",
};

function NewBadge() {
  return <span className="inline-flex items-center rounded-full border border-primary/30 bg-primary/10 px-1.5 py-0.5 text-[8px] font-black uppercase tracking-wider text-primary">NEW</span>;
}

export function Control() {
  const qc = useQueryClient();
  const { data } = useSuspenseQuery(robotSettingsQuery);
  const { data: hasAppAccess, isLoading: accessLoading } = useQuery(appAccessQuery);
  const { data: account } = useQuery(tradingAccountQuery);
  const { data: isOwner = false, isLoading: ownerLoading } = useQuery({ queryKey: ["mopsentry-owner-role"], queryFn: async () => { const profile = await apiRequest<{role:string;vps_entitled:boolean}>("/api/profile"); return profile.role === "owner" || profile.vps_entitled === true; }, staleTime: 60_000 });
  const { data: vpsReady, isLoading: vpsLoading, isError: vpsStatusError } = useQuery({ queryKey: ["mopsentry-vps-access"], queryFn: async () => (await apiRequest<{active:boolean}>("/api/vps/status")).active, enabled: !ownerLoading && !isOwner, refetchInterval: 15000 });
  const [s, setS] = useState<RobotSettings>(data);
  const [savedSettings, setSavedSettings] = useState<RobotSettings>(data);
  const [timeframeModal, setTimeframeModal] = useState<"higher" | "entry" | null>(null);
  const [wizardOpen, setWizardOpen] = useState(false);
  const [wizardStep, setWizardStep] = useState(0);
  const [startSlide, setStartSlide] = useState(0);
  const modalOpen = wizardOpen || Boolean(timeframeModal);
  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("configure") === "1") {
      setWizardOpen(true);
      window.history.replaceState({}, "", window.location.pathname);
    }
  }, []);
  useEffect(() => {
    if (!modalOpen) return;
    const scrollY = window.scrollY;
    const body = document.body;
    const root = document.documentElement;
    const previous = { position: body.style.position, top: body.style.top, width: body.style.width, overflow: body.style.overflow, rootOverflow: root.style.overflow };
    body.style.position = "fixed";
    body.style.top = `-${scrollY}px`;
    body.style.width = "100%";
    body.style.overflow = "hidden";
    root.style.overflow = "hidden";
    return () => {
      body.style.position = previous.position;
      body.style.top = previous.top;
      body.style.width = previous.width;
      body.style.overflow = previous.overflow;
      root.style.overflow = previous.rootOverflow;
      window.scrollTo(0, scrollY);
    };
  }, [modalOpen]);
  const [activityOpen, setActivityOpen] = useState(false);
  const { data: activityRows = [] } = useQuery({
    queryKey: ["mopsentry-activity-log"],
    queryFn: async () => {
      const result = await apiRequest<{events:{id:string;event_type:string;status:string;message:string;created_at:string}[]}>("/api/activity");
      return result.events.slice(0,12);
    },
    enabled: activityOpen,
    refetchInterval: activityOpen ? 10000 : false,
    staleTime: 5000,
  });
  const save = useMutation({
    mutationFn: async (patch: Partial<RobotSettings>) => {
      await saveRobotSettings(patch);
      return patch;
    },
    onSuccess: (patch) => {
      setSavedSettings((current) => ({ ...current, ...patch }));
      const runningChange = Object.prototype.hasOwnProperty.call(patch, "is_running");
      if (patch.is_running === true) window.dispatchEvent(new Event("mopsentry-open-logs"));
      void recordActivity(runningChange ? (patch.is_running ? "robot_started" : "robot_stopped") : "settings_saved", "saved", runningChange ? (patch.is_running ? "Robot start setting saved" : "Robot stop setting saved") : "Robot settings saved", patch as Record<string, unknown>).then(() => { if (patch.is_running === true) void qc.invalidateQueries({ queryKey: ["mopsentry-activity-log"] }); });
      void qc.invalidateQueries({ queryKey: robotSettingsQuery.queryKey });
    },
    onError: (e: Error) => { toast.error(e.message); void recordActivity("settings_save", "failed", e.message); },
  });

  const settingsDirty =
    s.strategy !== savedSettings.strategy ||
    s.timeframe !== savedSettings.timeframe ||
    s.higher_timeframe !== savedSettings.higher_timeframe ||
    s.scalper_frequency !== savedSettings.scalper_frequency ||
    s.maintenance_mode !== savedSettings.maintenance_mode ||
    s.scalper_strict_bias !== savedSettings.scalper_strict_bias ||
    s.automated_stop_loss !== savedSettings.automated_stop_loss ||
    Number(s.stop_loss_points) !== Number(savedSettings.stop_loss_points) ||
    s.coordinator_poll_seconds !== savedSettings.coordinator_poll_seconds ||
    Number(s.breakeven_trigger_points) !== Number(savedSettings.breakeven_trigger_points) ||
    Number(s.breakeven_lock_in_points) !== Number(savedSettings.breakeven_lock_in_points) ||
    s.break_even_enabled !== savedSettings.break_even_enabled ||
    Number(s.break_even_trigger) !== Number(savedSettings.break_even_trigger) ||
    Number(s.lot_size) !== Number(savedSettings.lot_size) ||
    Number(s.risk_percent) !== Number(savedSettings.risk_percent) ||
    Number(s.max_trades) !== Number(savedSettings.max_trades) ||
    s.alerts_enabled !== savedSettings.alerts_enabled ||
    JSON.stringify(s.pairs) !== JSON.stringify(savedSettings.pairs);

  const heartbeatAt = account?.last_heartbeat ? new Date(account.last_heartbeat).getTime() : 0;
  const connectionReady = account?.status === "connected" && Number.isFinite(heartbeatAt) && Date.now() - heartbeatAt >= 0 && Date.now() - heartbeatAt < 30_000;
  // Fall back to the Trend card if a saved strategy value is unknown.
  const selectedStrategy = { label: s.strategy === "scalper" ? "Trend · Aggressive" : "Trend · Standard", description: s.strategy === "scalper" ? "Aggressive Trend mode selected." : "Standard Trend mode selected.", detail: "Rapid is coming soon." };

  const vibrateDenied = () => { if (typeof navigator !== "undefined" && "vibrate" in navigator) navigator.vibrate([90, 45, 90]); };
  const toggleRun = () => {
    const next = !s.is_running;
    if (next && !accessLoading && hasAppAccess !== true) { vibrateDenied(); toast.error("MOPSENTRY access is not enabled for your account."); return; }
    if (next && !isOwner && vpsReady === false) { toast.message("An active MOPSENTRY VPS subscription is required before starting."); void navigate({ to: "/vps" }); return; }
    if (next && vpsStatusError) { toast.error("We could not verify your VPS status. Refresh and try again."); return; }
    if (next && !connectionReady) { toast.error("Connect MT5 and wait for a fresh EA check-in before starting."); return; }
    if (next && settingsDirty) { toast.error("Save your settings first, then press Start."); return; }
    setS({ ...s, is_running: next });
    if (next) igniteApp();
    save.mutate({ is_running: next }, { onSuccess: () => toast.success(next ? "Robot started" : "Robot stopped") });
  };
  const togglePair = (p: string) =>
    setS({ ...s, pairs: s.pairs.includes(p) ? s.pairs.filter((x) => x !== p) : [...s.pairs, p] });

  const saveAll = () =>
    save.mutate(
      {
        strategy: s.strategy,
        timeframe: s.timeframe,
        higher_timeframe: s.higher_timeframe,
        scalper_frequency: s.strategy === "scalper" ? "aggressive" : "standard",
        maintenance_mode: s.maintenance_mode,
        scalper_strict_bias: s.scalper_strict_bias,
        automated_stop_loss: s.automated_stop_loss,
        stop_loss_points: s.stop_loss_points,
        coordinator_poll_seconds: s.coordinator_poll_seconds,
        breakeven_trigger_points: s.breakeven_trigger_points,
        breakeven_lock_in_points: s.breakeven_lock_in_points,
        lot_size: s.lot_size,
        risk_percent: s.risk_percent,
        max_trades: s.max_trades,
        pairs: s.pairs,
        alerts_enabled: s.alerts_enabled,
        break_even_enabled: s.break_even_enabled,
        break_even_trigger: s.break_even_trigger,
      },
      { onSuccess: () => { toast.success("Settings saved. You can now press Start."); setWizardOpen(false); } },
    );

  return (
    <>
    <div className="relative mx-auto max-w-6xl space-y-5 pb-6" style={{ fontFamily: "Avenir Next, Inter, ui-sans-serif, system-ui, sans-serif" }}>
      <div className="pointer-events-none absolute -top-20 left-1/3 h-64 w-64 rounded-full bg-primary/10 blur-[100px]" />
      <div className="pointer-events-none absolute right-0 top-72 h-72 w-72 rounded-full bg-violet-500/[0.07] blur-[110px]" />

      <header className="relative overflow-hidden rounded-2xl border border-sky-400/20 bg-[radial-gradient(ellipse_at_top,rgba(37,99,235,.18),transparent_52%),linear-gradient(160deg,#071426,#030712)] px-4 py-4 shadow-[0_18px_55px_-28px_rgba(37,99,235,.55)] sm:px-5">
        <div className="absolute inset-0 opacity-30 [background-image:linear-gradient(rgba(56,189,248,.08)_1px,transparent_1px),linear-gradient(90deg,rgba(56,189,248,.08)_1px,transparent_1px)] [background-size:28px_28px]" />
        <div className="relative flex items-center justify-between gap-3">
          <div className="min-w-0"><p className="text-[10px] font-semibold text-slate-400">Your robot is ready when MT5 is connected.</p></div>
          <div className="inline-flex shrink-0 items-center gap-2 rounded-full border border-primary/30 bg-primary/10 px-3 py-2 text-[9px] font-black uppercase tracking-wider text-primary"><span className={cn("h-2 w-2 rounded-full",s.is_running?"animate-pulse bg-emerald-400":"bg-slate-500")}/>{s.is_running?"ONLINE":"STANDBY"}</div>
        </div>
      </header>

      <section className={cn("mops-robot-panel relative isolate overflow-hidden rounded-none border px-4 py-5 sm:px-6 sm:py-7",s.is_running&&"mops-robot-panel-live")}>
        <div aria-hidden="true" className="mops-robot-grid pointer-events-none absolute inset-0"/>
        <img src={MopsentryLogo} alt="" aria-hidden="true" className="mops-robot-watermark pointer-events-none absolute left-1/2 top-[40%] h-auto w-[min(94%,480px)] -translate-x-1/2 -translate-y-1/2 object-contain"/>
        <div className="relative mx-auto flex max-w-xl flex-col items-center text-center">
          
          <div className={cn("mops-orb-wrap relative mt-3 grid h-40 w-40 place-items-center sm:h-48 sm:w-48",s.is_running&&"mops-orb-live")}>
            <div aria-hidden="true" className="mops-candle-scene">
              {Array.from({length:11},(_,i)=><span key={i} className={cn("mops-candle",i%4===0||i%4===1?"mops-candle-up":"mops-candle-down")} style={{"--candle-height":`${22+((i*17)%31)}px`,"--candle-offset":`${((i*7)%13)-6}px`,animationDelay:`${i*-210}ms`} as React.CSSProperties}/>)}
            </div>
            <div className={cn("mops-orb",s.is_running?"mops-orb-live":"mops-orb-idle")}>
              <span className="mops-orb-ring mops-orb-ring-one"/>
              <span className="mops-orb-ring mops-orb-ring-two"/>

              <span className="mops-orb-spark mops-orb-spark-two"/>
              <span className="mops-orb-core" aria-hidden="true"/>
            </div>

          </div>
          <h2 className="mt-4 text-2xl font-black tracking-[.08em] text-white sm:text-3xl">MOPSENTRY EA</h2>
          <p className="mt-1 text-[10px] font-medium tracking-wide text-slate-400">Your automated trading companion</p>
          <div role="note" className="mops-setup-hint mt-8 w-full max-w-xs rounded-xl px-4 py-3 text-center text-[11px] font-black uppercase tracking-[.12em]">
            <span className="mops-setup-hint-dot" aria-hidden="true"/>
            GO TO SETTINGS TO SET UP YOUR BOT
          </div>
          
          
          <div className="mt-4 flex w-full flex-col gap-2 rounded-2xl border border-primary/25 bg-background/60 p-3 sm:p-4">
            {s.is_running ? <Button onClick={toggleRun} disabled={save.isPending} className="mops-start-button mops-stop-button h-[68px] w-full rounded-xl text-[11px] font-black tracking-[.12em] text-white"><Power className="mr-2 h-4 w-4"/> STOP ROBOT</Button> : <div
              role="slider"
              aria-label="Slide to start MOPSENTRY robot"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={startSlide}
              tabIndex={save.isPending ? -1 : 0}
              onPointerDown={(event) => {
                if (save.isPending) return;
                if (accessLoading || hasAppAccess !== true) {
                  vibrateDenied();
                  if (!accessLoading) toast.error("MOPSENTRY access is not enabled for your account.");
                  return;
                }
                event.preventDefault();
                event.currentTarget.setPointerCapture(event.pointerId);
                const rect = event.currentTarget.getBoundingClientRect();
                setStartSlide(Math.max(0, Math.min(100, ((event.clientX - rect.left) / rect.width) * 100)));
              }}
              onPointerMove={(event) => {
                if (!event.currentTarget.hasPointerCapture(event.pointerId) || save.isPending) return;
                const rect = event.currentTarget.getBoundingClientRect();
                setStartSlide(Math.max(0, Math.min(100, ((event.clientX - rect.left) / rect.width) * 100)));
              }}
              onPointerUp={(event) => {
                if (!event.currentTarget.hasPointerCapture(event.pointerId)) return;
                event.currentTarget.releasePointerCapture(event.pointerId);
                const completed = startSlide >= 92;
                setStartSlide(0);
                if (completed) toggleRun();
              }}
              onPointerCancel={() => setStartSlide(0)}
              onKeyDown={(event) => {
                if (event.key === "ArrowRight" || event.key === "End") {
                  event.preventDefault();
                  if (accessLoading || hasAppAccess !== true) {
                    vibrateDenied();
                    if (!accessLoading) toast.error("MOPSENTRY access is not enabled for your account.");
                    return;
                  }
                  setStartSlide(100);
                }
                if (event.key === "Enter" && startSlide >= 92) {
                  event.preventDefault();
                  setStartSlide(0);
                  toggleRun();
                }
              }}
              className={cn("mops-slide-start relative h-[68px] w-full select-none overflow-hidden rounded-2xl", save.isPending && "opacity-60")}
            >
              <div className="mops-slide-track-fill pointer-events-none absolute inset-y-0 left-0 rounded-2xl" style={{ width: `${startSlide}%` }} />
              <div className="mops-slide-label pointer-events-none absolute inset-0 flex items-center justify-center text-[11px] font-bold tracking-[.14em] text-slate-200">
                <span>{startSlide > 8 ? "KEEP SLIDING" : "SLIDE TO START"}</span>
                <ChevronRight className="ml-2 h-4 w-4" />
              </div>
              <span className="mops-slide-thumb pointer-events-none absolute left-1 top-1 grid h-[58px] w-[58px] place-items-center rounded-full" style={{ left: `${12 + startSlide * 0.76}%`, transform: "translateX(-50%)" }}>
                <ChevronRight className="h-5 w-5" />
              </span>
            </div>}
            <p className="text-center text-[9px] text-slate-500">{settingsDirty?"Save your setup changes before starting.":s.is_running?"MOPSENTRY is running.":"Slide to start when your MT5 account is connected."}</p>
          </div>
          <div className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl border border-white/10 bg-black/20 px-3 py-3 text-[10px] text-slate-300">
            <span className={cn("h-2 w-2 shrink-0 rounded-full",connectionReady?"animate-pulse bg-emerald-400":"bg-amber-300")}/>
            <span>{connectionReady?"MT5 connected · Monitoring robot status and market conditions...":"Waiting for a fresh MT5 / EA connection..."}</span>
          </div>
        </div>
        {!s.is_running&&!isOwner&&!vpsLoading&&vpsReady===false&&<Notice title="MOPSENTRY VPS required">Choose a VPS package before starting the robot.</Notice>}
        {!s.is_running&&vpsStatusError&&<Notice title="VPS status unavailable">Refresh this page before trying to start.</Notice>}
        {!s.is_running&&hasAppAccess!==true&&!accessLoading&&<Notice title="App Access required">Contact the MOPSENTRY administrator to enable access.</Notice>}
        {!s.is_running&&hasAppAccess===true&&!connectionReady&&<Notice title="MT5 / EA connection required">Connect MT5 and wait for a fresh EA check-in.</Notice>}
      </section>

      <section className="overflow-hidden rounded-2xl border border-primary/20 bg-gradient-to-br from-card/95 via-card to-slate-950/65 shadow-[0_14px_42px_-30px_rgba(56,189,248,.5)]">
        <button type="button" aria-expanded={activityOpen} onClick={() => setActivityOpen((open) => !open)} className="flex w-full items-center justify-between gap-3 p-3.5 text-left transition hover:bg-white/[.03]">
          <span className="flex min-w-0 items-center gap-2.5">
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl border border-primary/25 bg-primary/[.06] text-primary"><Activity className="h-4 w-4"/></span>
            <span className="min-w-0"><span className="block text-xs font-bold text-foreground">Activity log</span><span className="mt-0.5 block text-[10px] text-muted-foreground">{activityOpen ? `${activityRows.length} recent events` : "Tap to view recent robot activity"}</span></span>
          </span>
          <ChevronRight className={cn("h-4 w-4 shrink-0 text-primary transition-transform",activityOpen&&"rotate-90")}/>
        </button>
        {activityOpen && <div className="space-y-2 border-t border-white/[.07] p-3.5">
          {activityRows.length ? activityRows.map((item) => (
            <div key={item.id} className="flex items-start gap-3 rounded-xl border border-white/10 bg-black/10 p-3">
              <span className={cn("mt-1 h-2 w-2 shrink-0 rounded-full", item.status === "failed" ? "bg-rose-400" : item.status === "queued" ? "bg-amber-300" : item.status === "acknowledged" ? "bg-emerald-300" : "bg-primary")} />
              <div className="min-w-0 flex-1"><p className="text-xs font-semibold">{item.message}</p><p className="mt-1 text-[10px] uppercase tracking-wider text-muted-foreground">{String(item.status).replaceAll("_", " ")} · {new Date(item.created_at).toLocaleString()}</p></div>
            </div>
          )) : <p className="text-xs text-muted-foreground">No activity recorded yet. Saving settings or sending a robot command will appear here.</p>}
        </div>}
      </section>

      {timeframeModal && (() => {
        const options = timeframeModal === "higher" ? HIGHER_TIMEFRAMES : TIMEFRAMES;
        const selected = timeframeModal === "higher" ? s.higher_timeframe : s.timeframe;
        const radius = 112;
        return createPortal(<div className="fixed inset-0 z-[300] flex items-center justify-center overflow-hidden overscroll-none bg-background/95 p-2 backdrop-blur-md sm:p-4">
          <div role="dialog" aria-modal="true" aria-label={timeframeModal === "higher" ? "Choose higher timeframe" : "Choose entry timeframe"} className="w-full max-w-[360px] max-h-[calc(100dvh-16px)] overflow-hidden rounded-3xl border border-primary/25 bg-card p-3 shadow-[0_0_70px_-20px_rgba(34,211,238,.5)] sm:p-5">
            <div className="flex items-center justify-between">
              <div><p className="text-[10px] font-black uppercase tracking-[.2em] text-primary">Timeframe cycle · NEW</p><h3 className="mt-1 text-lg font-black text-white">{timeframeModal === "higher" ? "Higher timeframe" : "Entry timeframe"}</h3></div>
              <button type="button" onClick={() => setTimeframeModal(null)} className="rounded-lg border border-white/10 px-3 py-2 text-[10px] font-bold text-slate-300">CLOSE</button>
            </div>
            <div className="relative mx-auto mt-4 h-[300px] w-[300px] max-w-full rounded-full border border-primary/15 bg-[radial-gradient(circle,rgba(34,211,238,.12),rgba(7,20,38,.2)_58%,rgba(34,211,238,.04))]">
              <div className="absolute inset-[28px] rounded-full border border-dashed border-primary/20" />
              {options.map((timeframe, index) => {
                const angle = (-Math.PI / 2) + (index * 2 * Math.PI / options.length);
                const x = Math.cos(angle) * radius;
                const y = Math.sin(angle) * radius;
                const active = selected === timeframe;
                return <button key={timeframe} type="button" aria-pressed={active} onClick={() => { setS((current) => timeframeModal === "higher" ? { ...current, higher_timeframe: timeframe } : { ...current, timeframe }); setTimeframeModal(null); }}
                  style={{ left: `calc(50% + ${x}px)`, top: `calc(50% + ${y}px)` }}
                  className={cn("absolute grid h-12 w-12 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border text-[11px] font-black transition-all", active ? "scale-110 border-cyan-200 bg-primary text-slate-950 shadow-[0_0_24px_rgba(34,211,238,.65)]" : "border-cyan-200/25 bg-slate-900 text-primary-foreground hover:border-cyan-200/70 hover:bg-primary/15")}>{timeframe}</button>;
              })}
              <div className="absolute left-1/2 top-1/2 flex h-24 w-24 -translate-x-1/2 -translate-y-1/2 flex-col items-center justify-center rounded-full border border-cyan-200/30 bg-background/95 shadow-inner">
                <span className="text-[8px] font-bold uppercase tracking-widest text-primary">Selected</span><span className="mt-1 text-2xl font-black text-white">{selected}</span>
              </div>
            </div>
            <p className="mt-3 text-center text-[10px] text-slate-400">Tap an option around the circle to select it.</p>
          </div>
        </div>, document.body);
      })()}

    </div>
      {wizardOpen && createPortal(
        <div className="fixed inset-0 z-[200] flex h-[100dvh] w-screen items-center justify-center overflow-hidden overscroll-none bg-background/95 p-2 backdrop-blur-md sm:p-5" role="dialog" aria-modal="true" aria-labelledby="ea-wizard-title">
          <div className="flex max-h-[calc(100dvh-16px)] min-h-0 w-full max-w-xl flex-col overflow-hidden rounded-2xl border border-primary/25 bg-card shadow-[0_25px_100px_-25px_rgba(34,211,238,.45)] sm:max-h-[calc(100dvh-40px)] sm:rounded-3xl">
            <div className="shrink-0 border-b border-white/10 px-3 py-3 sm:p-5">
              <div className="flex items-center justify-between gap-3"><div><p className="text-[9px] font-black uppercase tracking-[.22em] text-primary">MOPSENTRY / GUIDED CONFIGURATION</p><h2 id="ea-wizard-title" className="mt-1 text-xl font-black text-white">Set up my EA</h2></div><button type="button" onClick={() => setWizardOpen(false)} className="rounded-lg border border-white/10 px-3 py-2 text-[10px] font-bold text-slate-300">CLOSE</button></div>
              <div className="mt-4 flex gap-1.5">{["Symbols","Strategy","Timeframes","Risk","Protection","Review"].map((label,index)=><div key={label} className="h-1.5 flex-1 rounded-full" style={{background:index<=wizardStep?"#22d3ee":"rgba(255,255,255,.12)"}} />)}</div>
              <div className="mt-2 flex items-center justify-between text-[9px] font-bold uppercase tracking-wider text-slate-400"><span>Step {wizardStep+1} of 6 · {["Symbols","Strategy","Timeframes","Risk","Protection","Review"][wizardStep]}</span><span>{Math.round(((wizardStep+1)/6)*100)}%</span></div>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 py-3 sm:p-5">
              {wizardStep===0 && <div><h3 className="text-lg font-black text-white">Which markets should MOPSENTRY trade?</h3><p className="mt-1 text-xs text-slate-400">Select as many symbols as you want. You can run several instruments from this one setup.</p><div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3">{ALL_PAIRS.map((pair)=><button key={pair} type="button" aria-pressed={s.pairs.includes(pair)} onClick={()=>togglePair(pair)} className={cn("rounded-xl border p-3 text-left text-xs font-bold transition",s.pairs.includes(pair)?"border-primary/50 bg-primary/10 text-primary-foreground":"border-white/10 bg-white/[0.03] text-slate-300 hover:border-primary/30")}><span className="flex items-center justify-between">{pair}{s.pairs.includes(pair)&&<Check className="h-4 w-4 text-primary"/>}</span><span className="mt-1 block text-[9px] font-medium text-slate-500">{pairLabels[pair]??"Trading instrument"}</span></button>)}</div><p className="mt-3 text-[10px] font-bold text-primary">{s.pairs.length} SYMBOL{ s.pairs.length===1?"":"S"} SELECTED</p></div>}
              {wizardStep===1 && <div><h3 className="text-lg font-black text-white">Choose your strategy</h3><p className="mt-1 text-xs text-slate-400">Choose the Trend mode that suits your trading style.</p><div className="mt-4 grid gap-3 sm:grid-cols-2"><button type="button" onClick={()=>setS({...s,strategy:"trend",scalper_frequency:"standard"})} className={cn("rounded-2xl border p-4 text-left",s.strategy==="trend"?"border-primary/50 bg-primary/10":"border-white/10 bg-white/[.03]")}><div className="flex items-center justify-between"><Activity className="h-5 w-5 text-primary"/><NewBadge/></div><p className="mt-3 text-base font-black text-white">Standard Trend</p><p className="mt-1 text-[10px] text-slate-400">Use the original Trend engine.</p></button><button type="button" onClick={()=>setS({...s,strategy:"scalper",scalper_frequency:"aggressive"})} className={cn("rounded-2xl border p-4 text-left",s.strategy==="scalper"?"border-primary/50 bg-primary/10":"border-white/10 bg-white/[.03]")}><div className="flex items-center justify-between"><Gauge className="h-5 w-5 text-violet-300"/><NewBadge/></div><p className="mt-3 text-base font-black text-white">Aggressive Trend</p><p className="mt-1 text-[10px] text-slate-400">Use the existing faster Trend engine.</p></button></div><div className="mt-3 rounded-xl border border-amber-300/20 bg-amber-300/[.05] p-3"><span className="text-[9px] font-black text-amber-200">NEW · COMING SOON</span><p className="mt-1 text-sm font-black text-white">Rapid</p><p className="mt-1 text-[10px] text-slate-400">A separate strategy is being developed and cannot be selected yet.</p></div></div>}
              {wizardStep===2 && <div><h3 className="text-lg font-black text-white">Set your timeframes</h3><p className="mt-1 text-xs text-slate-400">Choose the higher timeframe for direction and the entry timeframe for setup detection.</p><div className="mt-4 grid gap-3 sm:grid-cols-2"><button type="button" onClick={()=>setTimeframeModal("higher")} className="rounded-2xl border border-primary/25 bg-primary/[.06] p-4 text-left"><span className="text-[9px] font-black uppercase tracking-wider text-primary">Higher timeframe · NEW</span><span className="mt-3 block text-2xl font-black text-white">{s.higher_timeframe}</span><span className="mt-1 block text-[10px] text-slate-400">Open circular selector</span></button><button type="button" onClick={()=>setTimeframeModal("entry")} className="rounded-2xl border border-primary/25 bg-primary/[.05] p-4 text-left"><span className="text-[9px] font-black uppercase tracking-wider text-primary">Entry timeframe · NEW</span><span className="mt-3 block text-2xl font-black text-white">{s.timeframe}</span><span className="mt-1 block text-[10px] text-slate-400">Open circular selector</span></button></div></div>}
              {wizardStep===3 && <div><h3 className="text-lg font-black text-white">Set your trading risk</h3><p className="mt-1 text-xs text-slate-400">These limits apply to each selected symbol.</p><div className="mt-4 grid gap-3 sm:grid-cols-2"><label className="rounded-xl border border-white/10 bg-white/[.03] p-3 text-xs font-bold text-slate-200">Setup risk (%)<input type="number" min={0.01} max={100} step={0.01} value={s.risk_percent} onChange={e=>setS({...s,risk_percent:Number(e.target.value)})} className="mt-2 w-full rounded-lg border border-white/10 bg-slate-950 p-3 text-sm text-white"/></label><label className="rounded-xl border border-white/10 bg-white/[.03] p-3 text-xs font-bold text-slate-200">Lot size per entry<input type="number" min={0.01} max={100} step={0.01} value={s.lot_size} onChange={e=>setS({...s,lot_size:Number(e.target.value)})} className="mt-2 w-full rounded-lg border border-white/10 bg-slate-950 p-3 text-sm text-white"/></label><label className="rounded-xl border border-white/10 bg-white/[.03] p-3 text-xs font-bold text-slate-200">Maximum positions per symbol<input type="number" min={1} max={10} step={1} value={s.max_trades} onChange={e=>setS({...s,max_trades:Math.max(1,Math.min(10,Math.round(Number(e.target.value)||1)))})} className="mt-2 w-full rounded-lg border border-white/10 bg-slate-950 p-3 text-sm text-white"/></label></div></div>}
              {wizardStep===4 && <div><h3 className="text-lg font-black text-white">Protect your trades</h3><p className="mt-1 text-xs text-slate-400">Choose how stop-loss and break-even protection should work.</p><div className="mt-4 space-y-3"><div className="flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-white/[.03] p-3"><div><p className="text-xs font-bold text-white">Automated stop loss</p><p className="mt-1 text-[10px] text-slate-400">Apply the configured stop-loss and target distance.</p></div><Switch checked={s.automated_stop_loss} onCheckedChange={v=>setS({...s,automated_stop_loss:v})}/></div>{s.automated_stop_loss&&<label className="block rounded-xl border border-white/10 bg-white/[.03] p-3 text-xs font-bold text-slate-200">Stop-loss distance · MT5 points<input type="number" min={10} max={10000} step={10} value={s.stop_loss_points} onChange={e=>setS({...s,stop_loss_points:Number(e.target.value)})} className="mt-2 w-full rounded-lg border border-white/10 bg-slate-950 p-3 text-sm text-white"/></label>}<div className="flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-white/[.03] p-3"><div><p className="text-xs font-bold text-white">Break-even protection</p><p className="mt-1 text-[10px] text-slate-400">Move the stop when a trade reaches your trigger.</p></div><Switch checked={s.break_even_enabled} onCheckedChange={v=>setS({...s,break_even_enabled:v})}/></div>{s.break_even_enabled&&<div className="grid grid-cols-2 gap-2"><label className="text-[10px] font-bold text-slate-300">Trigger · points<input type="number" value={s.breakeven_trigger_points} onChange={e=>setS({...s,breakeven_trigger_points:Number(e.target.value)})} className="mt-1 w-full rounded-lg border border-white/10 bg-slate-950 p-2 text-sm text-white"/></label><label className="text-[10px] font-bold text-slate-300">Lock-in · points<input type="number" value={s.breakeven_lock_in_points} onChange={e=>setS({...s,breakeven_lock_in_points:Number(e.target.value)})} className="mt-1 w-full rounded-lg border border-white/10 bg-slate-950 p-2 text-sm text-white"/></label></div>}</div></div>}
              {wizardStep===5 && <div><h3 className="text-lg font-black text-white">Review your EA setup</h3><p className="mt-1 text-xs text-slate-400">Check the configuration before saving it to your connected EA.</p><div className="mt-4 space-y-2">{[["Symbols",s.pairs.join(", ")||"None selected"],["Strategy",s.strategy==="scalper"?"Aggressive Trend":"Standard Trend"],["Higher timeframe",s.higher_timeframe],["Entry timeframe",s.timeframe],["Setup risk",`${s.risk_percent}%`],["Lot size",String(s.lot_size)],["Max positions / symbol",String(s.max_trades)],["Automated stop loss",s.automated_stop_loss?"On":"Off"],["Break-even",s.break_even_enabled?"On":"Off"]].map(([label,value])=><div key={label} className="flex items-start justify-between gap-4 rounded-lg border border-white/10 bg-white/[.03] px-3 py-2.5"><span className="text-[10px] font-semibold text-slate-400">{label}</span><span className="max-w-[65%] text-right text-[10px] font-bold text-white">{value}</span></div>)}</div></div>}
            </div>
            <div className="flex shrink-0 items-center justify-between gap-3 border-t border-border bg-card p-3 sm:p-4"><button type="button" onClick={()=>wizardStep===0?setWizardOpen(false):setWizardStep(v=>v-1)} className="rounded-xl border border-white/10 px-4 py-3 text-[10px] font-bold text-slate-300">{wizardStep===0?"CANCEL":"BACK"}</button><button type="button" disabled={save.isPending || (wizardStep===0&&!s.pairs.length) || (wizardStep===3&&(s.risk_percent<0.01||s.risk_percent>100||s.lot_size<=0))} onClick={()=>{if(wizardStep<5){setWizardStep(v=>v+1);return;}saveAll();}} className="rounded-xl bg-gradient-to-r from-primary to-primary/80 px-5 py-3 text-[10px] font-black tracking-wider text-white disabled:opacity-40">{wizardStep===5?(save.isPending?"SAVING…":"SAVE MY EA SETUP"):"CONTINUE"}</button></div>
          </div>
        </div>, document.body
      )}

    </>
  );
}

function Metric({ icon: Icon, label, value }: { icon: React.ElementType; label: string; value: string }) {
  return (
    <div className="min-w-0 rounded-xl border border-white/10 bg-black/15 px-3 py-2.5 backdrop-blur-sm">
      <div className="flex items-center gap-1.5 text-[9px] font-semibold uppercase tracking-wider text-muted-foreground"><Icon className="h-3 w-3 text-primary" />{label}</div>
      <p className="mt-1 truncate text-sm font-black text-foreground sm:text-base">{value}</p>
    </div>
  );
}

function Notice({ title, children }: { title: string; children: React.ReactNode }) {
  return <div className="mt-2 flex items-start gap-2 rounded-lg border border-amber-400/15 bg-amber-400/[0.045] px-2.5 py-2 text-[9px] leading-snug text-muted-foreground"><span className="mt-0.5 h-1.5 w-1.5 shrink-0 rounded-full bg-amber-300/80"/><p className="min-w-0"><span className="mr-1 font-bold text-amber-200">{title}</span><span>{children}</span></p></div>;
}

function Section({ title, value, children, icon: Icon, accent = "cyan" }: {
  title: string; value?: string; children: React.ReactNode; icon: React.ElementType; accent?: "cyan" | "violet" | "blue" | "emerald";
}) {
  const accents = {
    cyan: "border-primary/25 text-primary",
    violet: "border-primary/25 text-primary",
    blue: "border-primary/25 text-primary",
    emerald: "border-emerald-300/25 text-emerald-200",
  };
  return (
    <section className={cn("group relative h-full overflow-hidden rounded-2xl border bg-gradient-to-br from-card/95 via-card to-slate-950/65 shadow-[0_14px_42px_-30px_rgba(56,189,248,.7)] transition-all duration-300 hover:-translate-y-0.5 hover:shadow-[0_18px_48px_-28px_rgba(56,189,248,.8)]", accents[accent])}>
      <div className="flex items-center justify-between gap-3 border-b border-white/[0.07] bg-white/[0.025] p-3.5">
        <span className="flex min-w-0 items-center gap-2.5">
          <span className={cn("grid h-9 w-9 shrink-0 place-items-center rounded-xl border bg-white/[0.035]", accents[accent])}><Icon className="h-4 w-4" /></span>
          <span className="truncate text-xs font-bold text-foreground">{title}</span>
        </span>
        {value && <span className="num max-w-[48%] truncate rounded-lg border border-white/10 bg-white/[0.05] px-2 py-1 text-[10px] font-semibold text-foreground">{value}</span>}
      </div>
      <div className="p-3.5">{children}</div>
    </section>
  );
}
