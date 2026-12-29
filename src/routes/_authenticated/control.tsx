import { createFileRoute, useNavigate } from "@tanstack/react-router";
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

export const Route = createFileRoute("/_authenticated/control")({
  head: () => ({ meta: [{ title: "Robot control — MOPSENTRY EA" }] }),
  loader: ({ context }) => context.queryClient.ensureQueryData(robotSettingsQuery),
  component: Control,
});

const pairLabels: Record<string, string> = {
  XAUUSD: "XAUUSD · Gold",
  US30: "US30 · Dow Jones",
  NAS100: "NAS100 / US100 · Nasdaq 100",
  BTCUSD: "BTCUSD · Bitcoin",
  GER30: "GER30 · German 30",
};

function NewBadge() {
  return <span className="inline-flex items-center rounded-full border border-cyan-300/30 bg-cyan-300/10 px-1.5 py-0.5 text-[8px] font-black uppercase tracking-wider text-cyan-200">NEW</span>;
}

function Control() {
  const qc = useQueryClient();
  const navigate = useNavigate();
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
  const modalOpen = wizardOpen || Boolean(timeframeModal);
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
  const [activePanel, setActivePanel] = useState<"setup" | "activity">("setup");
  const { data: activityRows = [] } = useQuery({
    queryKey: ["mopsentry-activity-log"],
    queryFn: async () => {
      const result = await apiRequest<{events:{id:string;event_type:string;status:string;message:string;created_at:string}[]}>("/api/activity");
      return result.events.slice(0,12);
    },
    enabled: activePanel === "activity",
    refetchInterval: activePanel === "activity" ? 10000 : false,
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

  const toggleRun = () => {
    const next = !s.is_running;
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
    <div className="relative mx-auto max-w-6xl space-y-5 pb-6">
      <div className="pointer-events-none absolute -top-20 left-1/3 h-64 w-64 rounded-full bg-cyan-500/10 blur-[100px]" />
      <div className="pointer-events-none absolute right-0 top-72 h-72 w-72 rounded-full bg-violet-500/[0.07] blur-[110px]" />

      <header className="relative overflow-hidden rounded-2xl border border-sky-400/20 bg-[radial-gradient(ellipse_at_top,rgba(37,99,235,.18),transparent_52%),linear-gradient(160deg,#071426,#030712)] px-4 py-4 shadow-[0_18px_55px_-28px_rgba(37,99,235,.55)] sm:px-5">
        <div className="absolute inset-0 opacity-30 [background-image:linear-gradient(rgba(56,189,248,.08)_1px,transparent_1px),linear-gradient(90deg,rgba(56,189,248,.08)_1px,transparent_1px)] [background-size:28px_28px]" />
        <div className="relative flex items-center justify-between gap-3">
          <div className="min-w-0"><div className="flex items-center gap-2 text-[9px] font-black uppercase tracking-[.24em] text-cyan-300"><Radio className="h-3.5 w-3.5"/> MOPSENTRY SYSTEM</div><h1 className="mt-1 text-xl font-black tracking-tight text-white sm:text-2xl">Robot command centre</h1></div>
          <div className="inline-flex shrink-0 items-center gap-2 rounded-full border border-sky-300/25 bg-sky-300/[.08] px-3 py-2 text-[9px] font-black uppercase tracking-wider text-sky-100"><span className={cn("h-2 w-2 rounded-full",s.is_running?"animate-pulse bg-emerald-400":"bg-slate-500")}/>{s.is_running?"ONLINE":"STANDBY"}</div>
        </div>
        <div className="relative mt-4 grid grid-cols-3 gap-2">
          <Metric icon={Target} label="Strategy" value={s.strategy==="scalper"?"Aggressive":"Standard"}/>
          <Metric icon={Gauge} label="Entry" value={s.timeframe}/>
          <Metric icon={Radio} label="Bias TF" value={s.higher_timeframe}/>
        </div>
      </header>

      <section className={cn("relative isolate overflow-hidden rounded-[28px] border px-4 py-5 sm:px-6 sm:py-7",s.is_running?"border-emerald-300/35 bg-[radial-gradient(ellipse_at_top,rgba(52,211,153,.18),transparent_55%),linear-gradient(160deg,#062522,#071426)] shadow-[0_0_48px_-24px_rgba(52,211,153,.6)]":"border-blue-400/35 bg-[radial-gradient(ellipse_at_top,rgba(37,99,235,.24),transparent_55%),radial-gradient(ellipse_at_bottom,rgba(8,145,178,.12),transparent_55%),linear-gradient(160deg,#071426,#030712)] shadow-[0_0_55px_-24px_rgba(37,99,235,.75)]")}>
        <div className="pointer-events-none absolute inset-0 opacity-25 [background-image:linear-gradient(rgba(56,189,248,.09)_1px,transparent_1px),linear-gradient(90deg,rgba(56,189,248,.09)_1px,transparent_1px)] [background-size:32px_32px]"/>
        <div className="relative mx-auto flex max-w-xl flex-col items-center text-center">
          <p className="text-[9px] font-black uppercase tracking-[.25em] text-cyan-200/80">Autonomous execution interface</p>
          <div className="relative mt-5 grid h-36 w-36 place-items-center rounded-full border border-blue-300/50 bg-[radial-gradient(circle,rgba(37,99,235,.3),rgba(7,20,38,.96)_68%)] shadow-[0_0_35px_-8px_rgba(37,99,235,.8)] sm:h-40 sm:w-40">
            <div className="absolute inset-2 rounded-full border border-cyan-300/25"/>
            <div className="absolute inset-5 rounded-full border border-dashed border-blue-200/30"/>
            <div className="grid h-20 w-20 place-items-center rounded-full border border-cyan-200/35 bg-slate-950/80 text-cyan-200 shadow-[0_0_28px_-8px_rgba(34,211,238,.75)] sm:h-24 sm:w-24">
              <Cpu className="h-11 w-11 sm:h-12 sm:w-12"/>
            </div>
            <span className={cn("absolute right-2 top-4 h-3 w-3 rounded-full ring-4 ring-[#071426]",s.is_running?"animate-pulse bg-emerald-400":"bg-slate-500")}/>
          </div>
          <h2 className="mt-5 text-2xl font-black tracking-[.08em] text-white sm:text-3xl">MOPSENTRY EA</h2>
          <p className="mt-1 text-xs font-bold tracking-[.22em] text-blue-200">TRADING COMMAND SYSTEM</p>
          <div className="mt-4 rounded-full border border-blue-300/35 bg-blue-400/[.07] px-4 py-2 text-[10px] font-semibold text-slate-200"><span className="text-blue-300">Powered by</span> MOPSENTRY</div>
          <div className="mt-5 flex w-full items-center justify-center gap-2 rounded-xl border border-white/10 bg-black/20 px-3 py-3 text-[10px] text-slate-300">
            <span className={cn("h-2 w-2 shrink-0 rounded-full",connectionReady?"animate-pulse bg-emerald-400":"bg-amber-300")}/>
            <span>{connectionReady?"MT5 connected · Monitoring robot status and market conditions...":"Waiting for a fresh MT5 / EA connection..."}</span>
          </div>
          <div className="mt-4 grid w-full grid-cols-2 gap-3 rounded-2xl border border-blue-300/30 bg-slate-950/55 p-3 sm:p-4">
            <Button onClick={toggleRun} disabled={save.isPending||(!s.is_running&&(ownerLoading||(!isOwner&&(vpsLoading||vpsStatusError||vpsReady!==true))||settingsDirty||accessLoading||hasAppAccess!==true||!connectionReady))} title={s.is_running?"Stop MOPSENTRY":!isOwner&&vpsReady===false?"Choose a MOPSENTRY VPS subscription first.":hasAppAccess!==true?"App Access is required to start.":!connectionReady?"A fresh MT5/EA connection is required to start.":"Start MOPSENTRY"} className={cn("h-16 rounded-xl text-[10px] font-black tracking-[.12em] text-white",s.is_running?"bg-gradient-to-r from-rose-500 to-red-600 shadow-[0_0_25px_-8px_rgba(244,63,94,.7)]":"bg-gradient-to-r from-cyan-400 to-blue-600 shadow-[0_0_28px_-8px_rgba(37,99,235,.85)]")}>
              <span className="flex flex-col items-center gap-1"><Power className="h-5 w-5"/>{s.is_running?"STOP ROBOT":"START ROBOT"}</span>
            </Button>
            <button type="button" onClick={()=>{setWizardStep(0);setWizardOpen(true);}} className="flex h-16 flex-col items-center justify-center gap-1 rounded-xl border border-blue-300/35 bg-blue-400/[.07] text-[10px] font-black tracking-[.12em] text-blue-100 transition hover:bg-blue-400/[.14]"><SlidersHorizontal className="h-5 w-5"/>SYMBOLS & SETUP</button>
          </div>
          <p className="mt-3 text-[9px] text-slate-500">{settingsDirty?"Setup changes need to be saved before activation.":s.is_running?"MOPSENTRY is running.":"Configure your symbols and settings before activation."}</p>
        </div>
        {!s.is_running&&isOwner&&<Notice title="MOPSENTRY VPS access active">This account has an approved MOPSENTRY VPS entitlement. No package purchase is required.</Notice>}
        {!s.is_running&&!isOwner&&!vpsLoading&&vpsReady===false&&<Notice title="MOPSENTRY VPS required">Choose a VPS package before starting the robot.</Notice>}
        {!s.is_running&&vpsStatusError&&<Notice title="VPS status unavailable">Refresh this page before trying to start.</Notice>}
        {!s.is_running&&hasAppAccess!==true&&!accessLoading&&<Notice title="App Access required">Contact the MOPSENTRY administrator to enable access.</Notice>}
        {!s.is_running&&hasAppAccess===true&&!connectionReady&&<Notice title="MT5 / EA connection required">Connect MT5 and wait for a fresh EA check-in.</Notice>}
      </section>

      <div id="robot-control-tabs" className="flex gap-2 rounded-xl border border-white/10 bg-black/20 p-1.5">
        {([["setup","EA Setup"],["activity","Activity"]] as const).map(([key,label])=><button key={key} type="button" onClick={()=>setActivePanel(key)} aria-pressed={activePanel===key} className={cn("min-h-10 flex-1 rounded-lg px-3 text-[11px] font-bold transition-colors",activePanel===key?"bg-sky-400/15 text-sky-200 shadow-[0_0_18px_-10px_rgba(34,211,238,.8)]":"text-muted-foreground hover:bg-white/5 hover:text-foreground")}>{label}</button>)}
      </div>

      {activePanel === "setup" && <Section title="Guided EA setup" value={s.pairs.length ? `${s.pairs.length} symbols selected` : "No symbols selected"} icon={Layers3} accent="cyan">
        <div className="rounded-2xl border border-cyan-300/20 bg-gradient-to-br from-cyan-400/[0.09] via-slate-950/30 to-violet-400/[0.07] p-5">
          <div className="flex items-start gap-3">
            <div className="grid h-11 w-11 shrink-0 place-items-center rounded-xl border border-cyan-300/25 bg-cyan-300/10 text-cyan-200"><Sparkles className="h-5 w-5" /></div>
            <div><p className="text-sm font-black">Set up your EA, one step at a time.</p><p className="mt-1 text-[11px] leading-relaxed text-muted-foreground">Choose all your trading symbols first, then configure your strategy, timeframes, risk and protection.</p></div>
          </div>
          <button type="button" onClick={() => { setWizardStep(0); setWizardOpen(true); }} className="mt-5 flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-cyan-400 to-blue-600 px-4 text-xs font-black tracking-[.12em] text-white shadow-[0_0_28px_-8px_rgba(34,211,238,.65)] transition hover:brightness-110">
            <SlidersHorizontal className="h-4 w-4" /> SET UP MY EA <ChevronRight className="h-4 w-4" />
          </button>
          <div className="mt-4 flex flex-wrap gap-2 text-[9px] font-semibold text-muted-foreground">
            <span className="rounded-full border border-white/10 px-2.5 py-1">{s.pairs.length} symbols</span>
            <span className="rounded-full border border-white/10 px-2.5 py-1">{s.strategy === "scalper" ? "Aggressive Trend" : "Standard Trend"}</span>
            <span className="rounded-full border border-white/10 px-2.5 py-1">{s.timeframe} entry</span>
          </div>
        </div>
      </Section>}

      {activePanel === "activity" && <Section title="Activity log" value={`${activityRows.length} recent events`} icon={Activity} accent="cyan">
        <div className="space-y-2">
          {activityRows.length ? activityRows.map((item) => (
            <div key={item.id} className="flex items-start gap-3 rounded-xl border border-white/10 bg-black/10 p-3">
              <span className={cn("mt-1 h-2 w-2 shrink-0 rounded-full", item.status === "failed" ? "bg-rose-400" : item.status === "queued" ? "bg-amber-300" : item.status === "acknowledged" ? "bg-emerald-300" : "bg-cyan-300")} />
              <div className="min-w-0 flex-1"><p className="text-xs font-semibold">{item.message}</p><p className="mt-1 text-[10px] uppercase tracking-wider text-muted-foreground">{String(item.status).replaceAll("_", " ")} · {new Date(item.created_at).toLocaleString()}</p></div>
            </div>
          )) : <p className="text-xs text-muted-foreground">No activity recorded yet. Saving settings or sending a robot command will appear here.</p>}
        </div>
      </Section>}

      {timeframeModal && (() => {
        const options = timeframeModal === "higher" ? HIGHER_TIMEFRAMES : TIMEFRAMES;
        const selected = timeframeModal === "higher" ? s.higher_timeframe : s.timeframe;
        const radius = 112;
        return createPortal(<div className="fixed inset-0 z-[300] flex items-center justify-center overflow-hidden overscroll-none bg-slate-950/90 p-2 backdrop-blur-md sm:p-4">
          <div role="dialog" aria-modal="true" aria-label={timeframeModal === "higher" ? "Choose higher timeframe" : "Choose entry timeframe"} className="w-full max-w-[360px] max-h-[calc(100dvh-16px)] overflow-hidden rounded-3xl border border-cyan-300/25 bg-[#071426] p-3 shadow-[0_0_70px_-20px_rgba(34,211,238,.5)] sm:p-5">
            <div className="flex items-center justify-between">
              <div><p className="text-[10px] font-black uppercase tracking-[.2em] text-cyan-300">Timeframe cycle · NEW</p><h3 className="mt-1 text-lg font-black text-white">{timeframeModal === "higher" ? "Higher timeframe" : "Entry timeframe"}</h3></div>
              <button type="button" onClick={() => setTimeframeModal(null)} className="rounded-lg border border-white/10 px-3 py-2 text-[10px] font-bold text-slate-300">CLOSE</button>
            </div>
            <div className="relative mx-auto mt-4 h-[300px] w-[300px] max-w-full rounded-full border border-cyan-300/15 bg-[radial-gradient(circle,rgba(34,211,238,.12),rgba(7,20,38,.2)_58%,rgba(34,211,238,.04))]">
              <div className="absolute inset-[28px] rounded-full border border-dashed border-cyan-300/20" />
              {options.map((timeframe, index) => {
                const angle = (-Math.PI / 2) + (index * 2 * Math.PI / options.length);
                const x = Math.cos(angle) * radius;
                const y = Math.sin(angle) * radius;
                const active = selected === timeframe;
                return <button key={timeframe} type="button" aria-pressed={active} onClick={() => { setS((current) => timeframeModal === "higher" ? { ...current, higher_timeframe: timeframe } : { ...current, timeframe }); setTimeframeModal(null); }}
                  style={{ left: `calc(50% + ${x}px)`, top: `calc(50% + ${y}px)` }}
                  className={cn("absolute grid h-12 w-12 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border text-[11px] font-black transition-all", active ? "scale-110 border-cyan-200 bg-cyan-300 text-slate-950 shadow-[0_0_24px_rgba(34,211,238,.65)]" : "border-cyan-200/25 bg-slate-900 text-cyan-100 hover:border-cyan-200/70 hover:bg-cyan-300/15")}>{timeframe}</button>;
              })}
              <div className="absolute left-1/2 top-1/2 flex h-24 w-24 -translate-x-1/2 -translate-y-1/2 flex-col items-center justify-center rounded-full border border-cyan-200/30 bg-slate-950/90 shadow-inner">
                <span className="text-[8px] font-bold uppercase tracking-widest text-cyan-300">Selected</span><span className="mt-1 text-2xl font-black text-white">{selected}</span>
              </div>
            </div>
            <p className="mt-3 text-center text-[10px] text-slate-400">Tap an option around the circle to select it.</p>
          </div>
        </div>, document.body);
      })()}

    </div>
      {wizardOpen && createPortal(
        <div className="fixed inset-0 z-[200] flex h-[100dvh] w-screen items-center justify-center overflow-hidden overscroll-none bg-slate-950/95 p-2 backdrop-blur-md sm:p-5" role="dialog" aria-modal="true" aria-labelledby="ea-wizard-title">
          <div className="flex max-h-[calc(100dvh-16px)] min-h-0 w-full max-w-xl flex-col overflow-hidden rounded-2xl border border-cyan-300/25 bg-[#071426] shadow-[0_25px_100px_-25px_rgba(34,211,238,.45)] sm:max-h-[calc(100dvh-40px)] sm:rounded-3xl">
            <div className="shrink-0 border-b border-white/10 px-3 py-3 sm:p-5">
              <div className="flex items-center justify-between gap-3"><div><p className="text-[9px] font-black uppercase tracking-[.22em] text-cyan-300">MOPSENTRY / GUIDED CONFIGURATION</p><h2 id="ea-wizard-title" className="mt-1 text-xl font-black text-white">Set up my EA</h2></div><button type="button" onClick={() => setWizardOpen(false)} className="rounded-lg border border-white/10 px-3 py-2 text-[10px] font-bold text-slate-300">CLOSE</button></div>
              <div className="mt-4 flex gap-1.5">{["Symbols","Strategy","Timeframes","Risk","Protection","Review"].map((label,index)=><div key={label} className="h-1.5 flex-1 rounded-full" style={{background:index<=wizardStep?"#22d3ee":"rgba(255,255,255,.12)"}} />)}</div>
              <div className="mt-2 flex items-center justify-between text-[9px] font-bold uppercase tracking-wider text-slate-400"><span>Step {wizardStep+1} of 6 · {["Symbols","Strategy","Timeframes","Risk","Protection","Review"][wizardStep]}</span><span>{Math.round(((wizardStep+1)/6)*100)}%</span></div>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 py-3 sm:p-5">
              {wizardStep===0 && <div><h3 className="text-lg font-black text-white">Which markets should MOPSENTRY trade?</h3><p className="mt-1 text-xs text-slate-400">Select as many symbols as you want. You can run several instruments from this one setup.</p><div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3">{ALL_PAIRS.map((pair)=><button key={pair} type="button" aria-pressed={s.pairs.includes(pair)} onClick={()=>togglePair(pair)} className={cn("rounded-xl border p-3 text-left text-xs font-bold transition",s.pairs.includes(pair)?"border-cyan-300/50 bg-cyan-300/10 text-cyan-100":"border-white/10 bg-white/[0.03] text-slate-300 hover:border-cyan-300/30")}><span className="flex items-center justify-between">{pair}{s.pairs.includes(pair)&&<Check className="h-4 w-4 text-cyan-300"/>}</span><span className="mt-1 block text-[9px] font-medium text-slate-500">{pairLabels[pair]??"Trading instrument"}</span></button>)}</div><p className="mt-3 text-[10px] font-bold text-cyan-200">{s.pairs.length} SYMBOL{ s.pairs.length===1?"":"S"} SELECTED</p></div>}
              {wizardStep===1 && <div><h3 className="text-lg font-black text-white">Choose your strategy</h3><p className="mt-1 text-xs text-slate-400">Choose the Trend mode that suits your trading style.</p><div className="mt-4 grid gap-3 sm:grid-cols-2"><button type="button" onClick={()=>setS({...s,strategy:"trend",scalper_frequency:"standard"})} className={cn("rounded-2xl border p-4 text-left",s.strategy==="trend"?"border-cyan-300/50 bg-cyan-300/10":"border-white/10 bg-white/[.03]")}><div className="flex items-center justify-between"><Activity className="h-5 w-5 text-cyan-300"/><NewBadge/></div><p className="mt-3 text-base font-black text-white">Standard Trend</p><p className="mt-1 text-[10px] text-slate-400">Use the original Trend engine.</p></button><button type="button" onClick={()=>setS({...s,strategy:"scalper",scalper_frequency:"aggressive"})} className={cn("rounded-2xl border p-4 text-left",s.strategy==="scalper"?"border-violet-300/50 bg-violet-300/10":"border-white/10 bg-white/[.03]")}><div className="flex items-center justify-between"><Gauge className="h-5 w-5 text-violet-300"/><NewBadge/></div><p className="mt-3 text-base font-black text-white">Aggressive Trend</p><p className="mt-1 text-[10px] text-slate-400">Use the existing faster Trend engine.</p></button></div><div className="mt-3 rounded-xl border border-amber-300/20 bg-amber-300/[.05] p-3"><span className="text-[9px] font-black text-amber-200">NEW · COMING SOON</span><p className="mt-1 text-sm font-black text-white">Rapid</p><p className="mt-1 text-[10px] text-slate-400">A separate strategy is being developed and cannot be selected yet.</p></div></div>}
              {wizardStep===2 && <div><h3 className="text-lg font-black text-white">Set your timeframes</h3><p className="mt-1 text-xs text-slate-400">Choose the higher timeframe for direction and the entry timeframe for setup detection.</p><div className="mt-4 grid gap-3 sm:grid-cols-2"><button type="button" onClick={()=>setTimeframeModal("higher")} className="rounded-2xl border border-cyan-300/25 bg-cyan-300/[.06] p-4 text-left"><span className="text-[9px] font-black uppercase tracking-wider text-cyan-200">Higher timeframe · NEW</span><span className="mt-3 block text-2xl font-black text-white">{s.higher_timeframe}</span><span className="mt-1 block text-[10px] text-slate-400">Open circular selector</span></button><button type="button" onClick={()=>setTimeframeModal("entry")} className="rounded-2xl border border-blue-300/25 bg-blue-300/[.05] p-4 text-left"><span className="text-[9px] font-black uppercase tracking-wider text-blue-200">Entry timeframe · NEW</span><span className="mt-3 block text-2xl font-black text-white">{s.timeframe}</span><span className="mt-1 block text-[10px] text-slate-400">Open circular selector</span></button></div></div>}
              {wizardStep===3 && <div><h3 className="text-lg font-black text-white">Set your trading risk</h3><p className="mt-1 text-xs text-slate-400">These limits apply to each selected symbol.</p><div className="mt-4 grid gap-3 sm:grid-cols-2"><label className="rounded-xl border border-white/10 bg-white/[.03] p-3 text-xs font-bold text-slate-200">Setup risk (%)<input type="number" min={0.01} max={100} step={0.01} value={s.risk_percent} onChange={e=>setS({...s,risk_percent:Number(e.target.value)})} className="mt-2 w-full rounded-lg border border-white/10 bg-slate-950 p-3 text-sm text-white"/></label><label className="rounded-xl border border-white/10 bg-white/[.03] p-3 text-xs font-bold text-slate-200">Lot size per entry<input type="number" min={0.01} max={100} step={0.01} value={s.lot_size} onChange={e=>setS({...s,lot_size:Number(e.target.value)})} className="mt-2 w-full rounded-lg border border-white/10 bg-slate-950 p-3 text-sm text-white"/></label><label className="rounded-xl border border-white/10 bg-white/[.03] p-3 text-xs font-bold text-slate-200">Maximum positions per symbol<input type="number" min={1} max={10} step={1} value={s.max_trades} onChange={e=>setS({...s,max_trades:Math.max(1,Math.min(10,Math.round(Number(e.target.value)||1)))})} className="mt-2 w-full rounded-lg border border-white/10 bg-slate-950 p-3 text-sm text-white"/></label></div></div>}
              {wizardStep===4 && <div><h3 className="text-lg font-black text-white">Protect your trades</h3><p className="mt-1 text-xs text-slate-400">Choose how stop-loss and break-even protection should work.</p><div className="mt-4 space-y-3"><div className="flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-white/[.03] p-3"><div><p className="text-xs font-bold text-white">Automated stop loss</p><p className="mt-1 text-[10px] text-slate-400">Apply the configured stop-loss and target distance.</p></div><Switch checked={s.automated_stop_loss} onCheckedChange={v=>setS({...s,automated_stop_loss:v})}/></div>{s.automated_stop_loss&&<label className="block rounded-xl border border-white/10 bg-white/[.03] p-3 text-xs font-bold text-slate-200">Stop-loss distance · MT5 points<input type="number" min={10} max={10000} step={10} value={s.stop_loss_points} onChange={e=>setS({...s,stop_loss_points:Number(e.target.value)})} className="mt-2 w-full rounded-lg border border-white/10 bg-slate-950 p-3 text-sm text-white"/></label>}<div className="flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-white/[.03] p-3"><div><p className="text-xs font-bold text-white">Break-even protection</p><p className="mt-1 text-[10px] text-slate-400">Move the stop when a trade reaches your trigger.</p></div><Switch checked={s.break_even_enabled} onCheckedChange={v=>setS({...s,break_even_enabled:v})}/></div>{s.break_even_enabled&&<div className="grid grid-cols-2 gap-2"><label className="text-[10px] font-bold text-slate-300">Trigger · points<input type="number" value={s.breakeven_trigger_points} onChange={e=>setS({...s,breakeven_trigger_points:Number(e.target.value)})} className="mt-1 w-full rounded-lg border border-white/10 bg-slate-950 p-2 text-sm text-white"/></label><label className="text-[10px] font-bold text-slate-300">Lock-in · points<input type="number" value={s.breakeven_lock_in_points} onChange={e=>setS({...s,breakeven_lock_in_points:Number(e.target.value)})} className="mt-1 w-full rounded-lg border border-white/10 bg-slate-950 p-2 text-sm text-white"/></label></div>}</div></div>}
              {wizardStep===5 && <div><h3 className="text-lg font-black text-white">Review your EA setup</h3><p className="mt-1 text-xs text-slate-400">Check the configuration before saving it to your connected EA.</p><div className="mt-4 space-y-2">{[["Symbols",s.pairs.join(", ")||"None selected"],["Strategy",s.strategy==="scalper"?"Aggressive Trend":"Standard Trend"],["Higher timeframe",s.higher_timeframe],["Entry timeframe",s.timeframe],["Setup risk",`${s.risk_percent}%`],["Lot size",String(s.lot_size)],["Max positions / symbol",String(s.max_trades)],["Automated stop loss",s.automated_stop_loss?"On":"Off"],["Break-even",s.break_even_enabled?"On":"Off"]].map(([label,value])=><div key={label} className="flex items-start justify-between gap-4 rounded-lg border border-white/10 bg-white/[.03] px-3 py-2.5"><span className="text-[10px] font-semibold text-slate-400">{label}</span><span className="max-w-[65%] text-right text-[10px] font-bold text-white">{value}</span></div>)}</div></div>}
            </div>
            <div className="flex shrink-0 items-center justify-between gap-3 border-t border-white/10 bg-[#071426] p-3 sm:p-4"><button type="button" onClick={()=>wizardStep===0?setWizardOpen(false):setWizardStep(v=>v-1)} className="rounded-xl border border-white/10 px-4 py-3 text-[10px] font-bold text-slate-300">{wizardStep===0?"CANCEL":"BACK"}</button><button type="button" disabled={save.isPending || (wizardStep===0&&!s.pairs.length) || (wizardStep===3&&(s.risk_percent<0.01||s.risk_percent>100||s.lot_size<=0))} onClick={()=>{if(wizardStep<5){setWizardStep(v=>v+1);return;}saveAll();}} className="rounded-xl bg-gradient-to-r from-cyan-400 to-blue-600 px-5 py-3 text-[10px] font-black tracking-wider text-white disabled:opacity-40">{wizardStep===5?(save.isPending?"SAVING…":"SAVE MY EA SETUP"):"CONTINUE"}</button></div>
          </div>
        </div>, document.body
      )}

    </>
  );
}

function Metric({ icon: Icon, label, value }: { icon: React.ElementType; label: string; value: string }) {
  return (
    <div className="min-w-0 rounded-xl border border-white/10 bg-black/15 px-3 py-2.5 backdrop-blur-sm">
      <div className="flex items-center gap-1.5 text-[9px] font-semibold uppercase tracking-wider text-muted-foreground"><Icon className="h-3 w-3 text-cyan-300" />{label}</div>
      <p className="mt-1 truncate text-sm font-black text-foreground sm:text-base">{value}</p>
    </div>
  );
}

function Notice({ title, children }: { title: string; children: React.ReactNode }) {
  return <div className="mt-3 rounded-xl border border-amber-400/20 bg-amber-400/[0.06] p-3 text-[11px] leading-relaxed text-muted-foreground"><p className="mb-1 font-bold text-amber-200">{title}</p>{children}</div>;
}

function Section({ title, value, children, icon: Icon, accent = "cyan" }: {
  title: string; value?: string; children: React.ReactNode; icon: React.ElementType; accent?: "cyan" | "violet" | "blue" | "emerald";
}) {
  const accents = {
    cyan: "border-cyan-300/25 text-cyan-200",
    violet: "border-violet-300/25 text-violet-200",
    blue: "border-blue-300/25 text-blue-200",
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
