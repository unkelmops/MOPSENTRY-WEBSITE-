import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { igniteApp } from "@/lib/ignite";
import { useMutation, useQuery, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  Activity, Bell, Check, ChevronRight, Cpu, Gauge, Layers3, Power,
  Radio, Save, ShieldCheck, SlidersHorizontal, Sparkles, Target, Waves,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Slider } from "@/components/ui/slider";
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

const strategyCards = [
  { id: "trend", label: "Trend", description: "Choose the Trend experience and set its pace." },
  { id: "rapid", label: "Rapid", description: "A new strategy is being prepared." },
] as const;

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
  const [strategyModal, setStrategyModal] = useState<"trend" | "rapid" | null>(null);
  const [timeframeModal, setTimeframeModal] = useState<"higher" | "entry" | null>(null);
  const [wizardOpen, setWizardOpen] = useState(false);
  const [wizardStep, setWizardStep] = useState(0);
  useEffect(() => {
    if (!wizardOpen) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = previous; };
  }, [wizardOpen]);
  const [activePanel, setActivePanel] = useState<"setup" | "risk" | "protection" | "instruments" | "activity">("setup");
  const robotTabsRef = useRef<HTMLDivElement>(null);
  const scrollToRobotTabs = () => robotTabsRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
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
      { onSuccess: () => toast.success("Settings saved. You can now press Start.") },
    );

  return (
    <>
    <div className="relative mx-auto max-w-6xl space-y-5 pb-6">
      <div className="pointer-events-none absolute -top-20 left-1/3 h-64 w-64 rounded-full bg-cyan-500/10 blur-[100px]" />
      <div className="pointer-events-none absolute right-0 top-72 h-72 w-72 rounded-full bg-violet-500/[0.07] blur-[110px]" />

      <header className="relative overflow-hidden rounded-3xl border border-sky-400/20 bg-[radial-gradient(ellipse_at_top_left,rgba(34,211,238,.15),transparent_48%),radial-gradient(ellipse_at_bottom_right,rgba(139,92,246,.13),transparent_48%),linear-gradient(135deg,hsl(var(--card)),rgba(7,16,33,.92))] p-5 shadow-[0_18px_65px_-35px_rgba(34,211,238,.45)] sm:p-6">
        <div className="absolute right-5 top-5 hidden h-24 w-24 items-center justify-center rounded-full border border-cyan-300/10 sm:flex">
          <div className="absolute inset-2 rounded-full border border-dashed border-violet-300/20" />
          <Cpu className="h-9 w-9 text-cyan-200/70" />
        </div>
        <div className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-[.24em] text-cyan-300">
          <Sparkles className="h-3.5 w-3.5" /> MOPSENTRY / CONTROL DECK
        </div>
        <div className="mt-3 flex flex-wrap items-end justify-between gap-4 pr-0 sm:pr-28">
          <div>
            <h1 className="text-2xl font-black tracking-tight sm:text-3xl">Robot control</h1>
            <p className="mt-1 max-w-xl text-xs leading-relaxed text-muted-foreground sm:text-sm">
              Strategy, risk and protection in one place.
            </p>
          </div>
          <div className="inline-flex items-center gap-2 rounded-full border border-sky-300/20 bg-sky-300/[0.07] px-3 py-1.5 text-[10px] font-semibold uppercase tracking-wider text-sky-200">
            <span className="relative flex h-2 w-2"><span className={cn("absolute inline-flex h-full w-full rounded-full opacity-60", s.is_running ? "animate-ping bg-emerald-400" : "bg-slate-400")} /><span className={cn("relative inline-flex h-2 w-2 rounded-full", s.is_running ? "bg-emerald-400" : "bg-slate-400")} /></span>
            {s.is_running ? "System active" : "System standby"}
          </div>
        </div>

        <div className="mt-6 grid grid-cols-3 gap-2 sm:gap-3">
          <Metric icon={Target} label="Strategy" value={selectedStrategy.label} />
          <Metric icon={Gauge} label="Entry TF" value={s.timeframe} />
          <Metric icon={Radio} label="HTF bias" value={s.higher_timeframe} />
        </div>
        <button type="button" onClick={scrollToRobotTabs}
          className="mt-4 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-cyan-300/25 bg-cyan-300/[0.07] px-4 py-2.5 text-[11px] font-bold uppercase tracking-[.16em] text-cyan-100 shadow-[0_0_22px_-14px_rgba(34,211,238,.9)] transition-all hover:border-cyan-300/50 hover:bg-cyan-300/[0.13] hover:text-white sm:w-auto">
          <SlidersHorizontal className="h-4 w-4" /> Robot controls <ChevronRight className="h-3.5 w-3.5" />
        </button>
      </header>

      <section className={cn(
        "relative overflow-hidden rounded-2xl border p-4 transition-all sm:p-5",
        s.is_running
          ? "border-emerald-400/35 bg-gradient-to-r from-emerald-500/15 via-card to-cyan-500/10 shadow-[0_0_35px_-20px_rgba(52,211,153,.6)]"
          : "border-sky-300/20 bg-gradient-to-r from-sky-500/[0.09] via-card to-violet-500/[0.08]",
      )}>
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <div className={cn("grid h-12 w-12 shrink-0 place-items-center rounded-2xl border", s.is_running ? "border-emerald-300/30 bg-emerald-400/15 text-emerald-300" : "border-sky-300/25 bg-sky-400/10 text-sky-200")}>
              <Power className="h-6 w-6" />
            </div>
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[.2em] text-muted-foreground">Execution status</p>
              <p className="text-xl font-black">{s.is_running ? "Robot running" : "Robot stopped"}</p>
              <p className="mt-0.5 text-xs text-muted-foreground">
                {settingsDirty ? "Unsaved configuration changes" : "Configuration is up to date"}
              </p>
            </div>
          </div>
          <Button
            onClick={toggleRun}
            disabled={save.isPending || (!s.is_running && (ownerLoading || (!isOwner && (vpsLoading || vpsStatusError || vpsReady !== true)) || settingsDirty || accessLoading || hasAppAccess !== true || !connectionReady))}
            title={s.is_running ? "Stop MOPSENTRY" : !isOwner && vpsReady === false ? "Choose a MOPSENTRY VPS subscription first." : hasAppAccess !== true ? "App Access is required to start." : !connectionReady ? "A fresh MT5/EA connection is required to start." : "Start MOPSENTRY"}
            className={cn(
              "h-12 min-w-36 rounded-xl px-6 font-bold tracking-wide shadow-lg transition-all",
              s.is_running
                ? "bg-rose-500 text-white shadow-rose-500/20 hover:bg-rose-600"
                : "bg-gradient-to-r from-cyan-400 to-blue-600 text-white shadow-[0_0_26px_-5px_rgba(34,211,238,.85)] hover:brightness-125 hover:shadow-[0_0_34px_-4px_rgba(34,211,238,.95)]",
            )}
          >
            <Power className="mr-2 h-4 w-4" /> {s.is_running ? "STOP ROBOT" : "START ROBOT"}
          </Button>
        </div>
        <p className="mt-3 border-t border-white/[0.07] pt-3 text-[11px] leading-relaxed text-muted-foreground">
          {settingsDirty ? "Save your settings first, then start the robot." : "The EA receives saved settings at its next check-in."}
        </p>
        {!s.is_running && isOwner && <Notice title="MOPSENTRY VPS access active">This account has an approved MOPSENTRY VPS entitlement. No package purchase is required for this account.</Notice>}
        {!s.is_running && !isOwner && !vpsLoading && vpsReady === false && <Notice title="MOPSENTRY VPS required">Your robot needs an active MOPSENTRY VPS subscription before it can be started from this workspace. Choose a VPS package to continue.</Notice>}
        {!s.is_running && vpsStatusError && <Notice title="VPS status unavailable">We could not verify your VPS subscription. Refresh this page before trying to start.</Notice>}
        {!s.is_running && hasAppAccess !== true && !accessLoading && (
          <Notice title="App Access required">Your account does not currently have App Access enabled. Contact the MOPSENTRY administrator to have access granted.</Notice>
        )}
        {!s.is_running && hasAppAccess === true && !connectionReady && (
          <Notice title="MT5/EA connection required">Connect MT5 and wait for a fresh EA check-in before starting. This confirms the EA connection, not the VPS host itself.</Notice>
        )}
      </section>

      <div ref={robotTabsRef} id="robot-control-tabs" className="scroll-mt-24 flex gap-2 overflow-x-auto rounded-2xl border border-white/10 bg-black/20 p-1.5 sm:grid sm:grid-cols-5">
        {([["setup", "Setup"], ["risk", "Risk"], ["protection", "Protection"], ["instruments", "Pairs"], ["activity", "Activity"]] as const).map(([key, label]) => (
          <button key={key} type="button" onClick={() => setActivePanel(key)} aria-pressed={activePanel === key}
            className={cn("min-h-10 flex-1 whitespace-nowrap rounded-xl px-3 text-[11px] font-bold transition-colors", activePanel === key ? "bg-sky-400/15 text-sky-200 shadow-[0_0_18px_-10px_rgba(34,211,238,.8)]" : "text-muted-foreground hover:bg-white/5 hover:text-foreground")}>{label}</button>
        ))}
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

      {activePanel === "risk" && <Section title="Risk & execution" value={`${Number(s.risk_percent).toFixed(2)}% setup risk` } icon={Gauge} accent="blue">
        <div className="mb-3 max-w-sm rounded-xl border border-sky-300/15 bg-sky-400/[0.04] p-3">
          <label className="text-xs font-semibold">Setup Risk (%)
            <input type="number" min={0.01} max={100} step={0.01} value={s.risk_percent} onChange={(e) => setS({ ...s, risk_percent: Number(e.target.value) })} className="mt-1 w-full rounded-lg border border-white/10 bg-black/20 p-2 text-sm" />
          </label>
          <p className="mt-2 text-[10px] leading-relaxed text-muted-foreground">Maximum combined stop-loss risk for this symbol setup. MOPSENTRY sizes each order from its own entry-to-stop distance and checks existing plus proposed orders before placing any.</p>
        </div>
        <div className="mb-3 max-w-sm rounded-xl border border-sky-300/15 bg-sky-400/[0.04] p-3">
          <label className="text-xs font-semibold">Fixed lot size per entry
            <input type="number" min={0.01} max={100} step={0.01} value={s.lot_size} onChange={(e) => setS({ ...s, lot_size: Number(e.target.value) })} className="mt-1 w-full rounded-lg border border-white/10 bg-black/20 p-2 text-sm" />
          </label>
          <p className="mt-2 text-[10px] leading-relaxed text-muted-foreground">This is the requested volume per entry. The EA may reduce it to stay within your combined Setup Risk budget and applies the broker's lot step.</p>
        </div>
        <div className="mb-3 max-w-sm rounded-xl border border-sky-300/15 bg-sky-400/[0.04] p-3">
          <label className="text-xs font-semibold">Maximum positions per symbol
            <input type="number" min={1} max={10} step={1} value={s.max_trades} onChange={(e) => setS({ ...s, max_trades: Math.max(1, Math.min(10, Math.round(Number(e.target.value) || 1))) })} className="mt-1 w-full rounded-lg border border-white/10 bg-black/20 p-2 text-sm" />
          </label>
          <p className="mt-2 text-[10px] leading-relaxed text-muted-foreground">Choose 1–10 entries per symbol. This is not an account-wide trade cap.</p>
        </div>
        <div className="grid gap-3 md:grid-cols-2">
        </div>
        <div className="mt-4 max-w-xs">
          <label className="text-xs font-semibold">EA check-in interval · seconds
            <input type="number" min={5} max={30} value={s.coordinator_poll_seconds} onChange={(e) => setS({...s,coordinator_poll_seconds:Number(e.target.value)})} className="mt-1 w-full rounded-lg border border-white/10 bg-black/20 p-2 text-sm"/>
          </label>
        </div>
        <p className="mt-3 text-[10px] leading-relaxed text-muted-foreground">This limit is applied separately to each selected symbol across all charts on the same MT5 account. For example, a limit of 2 allows up to 2 MOPSENTRY positions or pending orders on Gold and 2 on NAS100. Save your settings; connected EA charts apply the updated limit on their next coordinator sync. Setup Risk (%) is the combined loss budget for the setup.</p>
      </Section>}

      {activePanel === "protection" && <>
      <Section title="Automated stop loss" value={s.automated_stop_loss ? `ON · 1:3 RISK/REWARD` : "OFF · MANUAL SL / TP"} icon={ShieldCheck} accent="cyan">
        <div className="flex items-center justify-between gap-3 rounded-xl border border-cyan-300/15 bg-cyan-400/[0.045] p-3">
          <div><p className="text-xs font-bold">Automated Stop Loss</p><p className="mt-0.5 text-[10px] text-muted-foreground">When enabled, MOPSENTRY applies automated stop-loss and take-profit management using your selected risk settings.</p></div>
          <Switch checked={s.automated_stop_loss} onCheckedChange={(enabled) => setS({ ...s, automated_stop_loss: enabled })} />
        </div>
        {s.automated_stop_loss ? <div className="mt-4"><SliderPanel title="Stop-loss distance" value={String(s.stop_loss_points)} suffix="MT5 POINTS · AUTOMATED TARGET" min={10} max={10000} step={10} current={Number(s.stop_loss_points)} onChange={(v) => setS({...s,stop_loss_points:v})}/><p className="mt-2 text-[10px] text-muted-foreground">This stop distance applies to your selected Trend mode.</p></div> : <p className="mt-3 text-[10px] leading-relaxed text-amber-200">Manual mode: the EA will submit new trades without an SL or TP and will not move existing stops. You must manage both manually in MT5.</p>}
      </Section>
            <Section title="Break-even protection" value={s.break_even_enabled ? `ON · ${Number(s.breakeven_trigger_points).toFixed(0)} points` : "OFF"} icon={ShieldCheck} accent="emerald">
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-300/15 bg-emerald-400/[0.045] p-3">
          <div className="flex items-center gap-3">
            <div className="grid h-9 w-9 place-items-center rounded-xl bg-emerald-400/10 text-emerald-300"><ShieldCheck className="h-5 w-5" /></div>
            <div><p className="text-xs font-bold">Enable break-even</p><p className="mt-0.5 text-[10px] text-muted-foreground">Move the stop after the position reaches the point trigger.</p></div>
          </div>
          <Switch checked={s.break_even_enabled} onCheckedChange={(enabled) => setS({ ...s, break_even_enabled: enabled })} />
        </div>
        {s.break_even_enabled && <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <SliderPanel title="Trigger distance" value={String(s.breakeven_trigger_points)} suffix="POINTS IN PROFIT" min={0} max={3000} step={10} current={Number(s.breakeven_trigger_points)} onChange={(v) => setS({...s,breakeven_trigger_points:v})}/>
          <SliderPanel title="Lock-in distance" value={String(s.breakeven_lock_in_points)} suffix="POINTS BEYOND ENTRY" min={0} max={500} step={5} current={Number(s.breakeven_lock_in_points)} onChange={(v) => setS({...s,breakeven_lock_in_points:v})}/>
        </div>}
      </Section></>}

      {activePanel === "instruments" && <div className="grid items-stretch gap-3 lg:grid-cols-[1.25fr_.75fr]">
        <Section title="Trading instruments" value={`${s.pairs.length} selected`} icon={Target} accent="cyan">
          <div className="flex flex-wrap gap-2">
            {ALL_PAIRS.map((p) => (
              <button key={p} type="button" onClick={() => togglePair(p)} aria-pressed={s.pairs.includes(p)}
                className={cn("num rounded-lg border px-3 py-2 text-[11px] font-semibold transition-all",
                  s.pairs.includes(p) ? "border-cyan-300/40 bg-cyan-300/10 text-cyan-200 shadow-[0_0_18px_-12px_rgba(34,211,238,.8)]" : "border-white/10 bg-black/10 text-muted-foreground hover:border-cyan-300/25")}>
                {s.pairs.includes(p) && <Check className="mr-1 inline h-3 w-3" />}{p}
              </button>
            ))}
          </div>
        </Section>
        <Section title="Signal alerts" value={s.alerts_enabled ? "ENABLED" : "MUTED"} icon={Bell} accent="violet">
          <div className="flex items-center justify-between gap-3 rounded-xl border border-violet-300/15 bg-violet-400/[0.05] p-3">
            <div><p className="text-xs font-bold">Trading notifications</p><p className="mt-0.5 text-[10px] text-muted-foreground">Get signal notifications.</p></div>
            <Switch checked={s.alerts_enabled} onCheckedChange={(v) => setS({ ...s, alerts_enabled: v })} />
          </div>
        </Section>
      </div>}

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
        return createPortal(<div className="fixed inset-0 z-[300] flex items-center justify-center bg-slate-950/85 p-4 backdrop-blur-sm" onMouseDown={(event) => { if (event.target === event.currentTarget) setTimeframeModal(null); }}>
          <div role="dialog" aria-modal="true" aria-label={timeframeModal === "higher" ? "Choose higher timeframe" : "Choose entry timeframe"} className="w-full max-w-[360px] rounded-3xl border border-cyan-300/25 bg-[#071426] p-5 shadow-[0_0_70px_-20px_rgba(34,211,238,.5)]">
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
      <div className="sticky bottom-3 z-20 rounded-2xl border border-sky-300/30 bg-slate-950/95 p-3 shadow-[0_0_30px_-8px_rgba(34,211,238,.55)] backdrop-blur-xl sm:p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <div className={cn("grid h-9 w-9 place-items-center rounded-xl", settingsDirty ? "bg-amber-400/10 text-amber-300" : "bg-emerald-400/10 text-emerald-300")}>
              {settingsDirty ? <SlidersHorizontal className="h-4 w-4" /> : <Check className="h-4 w-4" />}
            </div>
            <div><p className="text-xs font-bold">{settingsDirty ? "Unsaved changes" : "All settings saved"}</p><p className="text-[10px] text-muted-foreground">{settingsDirty ? "Save before starting the robot" : "Ready when your MT5 connection is online"}</p></div>
          </div>
          <Button onClick={saveAll} disabled={save.isPending || !settingsDirty} className="h-10 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 px-5 font-bold text-white shadow-lg shadow-cyan-500/15 hover:brightness-110">
            {save.isPending ? <><Activity className="mr-2 h-4 w-4 animate-pulse" /> Saving…</> : <><Save className="mr-2 h-4 w-4" /> Save settings</>}
          </Button>
        </div>
      </div>
    </div>
      {wizardOpen && createPortal(
        <div className="fixed inset-0 z-[200] flex items-center justify-center overflow-y-auto bg-slate-950/90 p-3 backdrop-blur-md sm:p-6" role="dialog" aria-modal="true" aria-labelledby="ea-wizard-title" onMouseDown={(event) => { if (event.target === event.currentTarget) setWizardOpen(false); }}>
          <div className="my-auto flex max-h-[94dvh] w-full max-w-2xl flex-col overflow-hidden rounded-3xl border border-cyan-300/25 bg-[#071426] shadow-[0_25px_100px_-25px_rgba(34,211,238,.45)]">
            <div className="shrink-0 border-b border-white/10 p-4 sm:p-5">
              <div className="flex items-center justify-between gap-3"><div><p className="text-[9px] font-black uppercase tracking-[.22em] text-cyan-300">MOPSENTRY / GUIDED CONFIGURATION</p><h2 id="ea-wizard-title" className="mt-1 text-xl font-black text-white">Set up my EA</h2></div><button type="button" onClick={() => setWizardOpen(false)} className="rounded-lg border border-white/10 px-3 py-2 text-[10px] font-bold text-slate-300">CLOSE</button></div>
              <div className="mt-4 flex gap-1.5">{["Symbols","Strategy","Timeframes","Risk","Protection","Review"].map((label,index)=><div key={label} className="h-1.5 flex-1 rounded-full" style={{background:index<=wizardStep?"#22d3ee":"rgba(255,255,255,.12)"}} />)}</div>
              <div className="mt-2 flex items-center justify-between text-[9px] font-bold uppercase tracking-wider text-slate-400"><span>Step {wizardStep+1} of 6 · {["Symbols","Strategy","Timeframes","Risk","Protection","Review"][wizardStep]}</span><span>{Math.round(((wizardStep+1)/6)*100)}%</span></div>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-4 sm:p-5">
              {wizardStep===0 && <div><h3 className="text-lg font-black text-white">Which markets should MOPSENTRY trade?</h3><p className="mt-1 text-xs text-slate-400">Select as many symbols as you want. You can run several instruments from this one setup.</p><div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3">{ALL_PAIRS.map((pair)=><button key={pair} type="button" aria-pressed={s.pairs.includes(pair)} onClick={()=>togglePair(pair)} className={cn("rounded-xl border p-3 text-left text-xs font-bold transition",s.pairs.includes(pair)?"border-cyan-300/50 bg-cyan-300/10 text-cyan-100":"border-white/10 bg-white/[0.03] text-slate-300 hover:border-cyan-300/30")}><span className="flex items-center justify-between">{pair}{s.pairs.includes(pair)&&<Check className="h-4 w-4 text-cyan-300"/>}</span><span className="mt-1 block text-[9px] font-medium text-slate-500">{pairLabels[pair]??"Trading instrument"}</span></button>)}</div><p className="mt-3 text-[10px] font-bold text-cyan-200">{s.pairs.length} SYMBOL{ s.pairs.length===1?"":"S"} SELECTED</p></div>}
              {wizardStep===1 && <div><h3 className="text-lg font-black text-white">Choose your strategy</h3><p className="mt-1 text-xs text-slate-400">Choose the Trend mode that suits your trading style.</p><div className="mt-4 grid gap-3 sm:grid-cols-2"><button type="button" onClick={()=>setS({...s,strategy:"trend",scalper_frequency:"standard"})} className={cn("rounded-2xl border p-4 text-left",s.strategy==="trend"?"border-cyan-300/50 bg-cyan-300/10":"border-white/10 bg-white/[.03]")}><div className="flex items-center justify-between"><Activity className="h-5 w-5 text-cyan-300"/><NewBadge/></div><p className="mt-3 text-base font-black text-white">Standard Trend</p><p className="mt-1 text-[10px] text-slate-400">Use the original Trend engine.</p></button><button type="button" onClick={()=>setS({...s,strategy:"scalper",scalper_frequency:"aggressive"})} className={cn("rounded-2xl border p-4 text-left",s.strategy==="scalper"?"border-violet-300/50 bg-violet-300/10":"border-white/10 bg-white/[.03]")}><div className="flex items-center justify-between"><Gauge className="h-5 w-5 text-violet-300"/><NewBadge/></div><p className="mt-3 text-base font-black text-white">Aggressive Trend</p><p className="mt-1 text-[10px] text-slate-400">Use the existing faster Trend engine.</p></button></div><div className="mt-3 rounded-xl border border-amber-300/20 bg-amber-300/[.05] p-3"><span className="text-[9px] font-black text-amber-200">NEW · COMING SOON</span><p className="mt-1 text-sm font-black text-white">Rapid</p><p className="mt-1 text-[10px] text-slate-400">A separate strategy is being developed and cannot be selected yet.</p></div></div>}
              {wizardStep===2 && <div><h3 className="text-lg font-black text-white">Set your timeframes</h3><p className="mt-1 text-xs text-slate-400">Choose the higher timeframe for direction and the entry timeframe for setup detection.</p><div className="mt-4 grid gap-3 sm:grid-cols-2"><button type="button" onClick={()=>setTimeframeModal("higher")} className="rounded-2xl border border-cyan-300/25 bg-cyan-300/[.06] p-4 text-left"><span className="text-[9px] font-black uppercase tracking-wider text-cyan-200">Higher timeframe · NEW</span><span className="mt-3 block text-2xl font-black text-white">{s.higher_timeframe}</span><span className="mt-1 block text-[10px] text-slate-400">Open circular selector</span></button><button type="button" onClick={()=>setTimeframeModal("entry")} className="rounded-2xl border border-blue-300/25 bg-blue-300/[.05] p-4 text-left"><span className="text-[9px] font-black uppercase tracking-wider text-blue-200">Entry timeframe · NEW</span><span className="mt-3 block text-2xl font-black text-white">{s.timeframe}</span><span className="mt-1 block text-[10px] text-slate-400">Open circular selector</span></button></div></div>}
              {wizardStep===3 && <div><h3 className="text-lg font-black text-white">Set your trading risk</h3><p className="mt-1 text-xs text-slate-400">These limits apply to each selected symbol.</p><div className="mt-4 grid gap-3 sm:grid-cols-2"><label className="rounded-xl border border-white/10 bg-white/[.03] p-3 text-xs font-bold text-slate-200">Setup risk (%)<input type="number" min={0.01} max={100} step={0.01} value={s.risk_percent} onChange={e=>setS({...s,risk_percent:Number(e.target.value)})} className="mt-2 w-full rounded-lg border border-white/10 bg-slate-950 p-3 text-sm text-white"/></label><label className="rounded-xl border border-white/10 bg-white/[.03] p-3 text-xs font-bold text-slate-200">Lot size per entry<input type="number" min={0.01} max={100} step={0.01} value={s.lot_size} onChange={e=>setS({...s,lot_size:Number(e.target.value)})} className="mt-2 w-full rounded-lg border border-white/10 bg-slate-950 p-3 text-sm text-white"/></label><label className="rounded-xl border border-white/10 bg-white/[.03] p-3 text-xs font-bold text-slate-200">Maximum positions per symbol<input type="number" min={1} max={10} step={1} value={s.max_trades} onChange={e=>setS({...s,max_trades:Math.max(1,Math.min(10,Math.round(Number(e.target.value)||1)))})} className="mt-2 w-full rounded-lg border border-white/10 bg-slate-950 p-3 text-sm text-white"/></label></div></div>}
              {wizardStep===4 && <div><h3 className="text-lg font-black text-white">Protect your trades</h3><p className="mt-1 text-xs text-slate-400">Choose how stop-loss and break-even protection should work.</p><div className="mt-4 space-y-3"><div className="flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-white/[.03] p-3"><div><p className="text-xs font-bold text-white">Automated stop loss</p><p className="mt-1 text-[10px] text-slate-400">Apply the configured stop-loss and target distance.</p></div><Switch checked={s.automated_stop_loss} onCheckedChange={v=>setS({...s,automated_stop_loss:v})}/></div>{s.automated_stop_loss&&<label className="block rounded-xl border border-white/10 bg-white/[.03] p-3 text-xs font-bold text-slate-200">Stop-loss distance · MT5 points<input type="number" min={10} max={10000} step={10} value={s.stop_loss_points} onChange={e=>setS({...s,stop_loss_points:Number(e.target.value)})} className="mt-2 w-full rounded-lg border border-white/10 bg-slate-950 p-3 text-sm text-white"/></label>}<div className="flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-white/[.03] p-3"><div><p className="text-xs font-bold text-white">Break-even protection</p><p className="mt-1 text-[10px] text-slate-400">Move the stop when a trade reaches your trigger.</p></div><Switch checked={s.break_even_enabled} onCheckedChange={v=>setS({...s,break_even_enabled:v})}/></div>{s.break_even_enabled&&<div className="grid grid-cols-2 gap-2"><label className="text-[10px] font-bold text-slate-300">Trigger · points<input type="number" value={s.breakeven_trigger_points} onChange={e=>setS({...s,breakeven_trigger_points:Number(e.target.value)})} className="mt-1 w-full rounded-lg border border-white/10 bg-slate-950 p-2 text-sm text-white"/></label><label className="text-[10px] font-bold text-slate-300">Lock-in · points<input type="number" value={s.breakeven_lock_in_points} onChange={e=>setS({...s,breakeven_lock_in_points:Number(e.target.value)})} className="mt-1 w-full rounded-lg border border-white/10 bg-slate-950 p-2 text-sm text-white"/></label></div>}</div></div>}
              {wizardStep===5 && <div><h3 className="text-lg font-black text-white">Review your EA setup</h3><p className="mt-1 text-xs text-slate-400">Check the configuration before saving it to your connected EA.</p><div className="mt-4 space-y-2">{[["Symbols",s.pairs.join(", ")||"None selected"],["Strategy",s.strategy==="scalper"?"Aggressive Trend":"Standard Trend"],["Higher timeframe",s.higher_timeframe],["Entry timeframe",s.timeframe],["Setup risk",`${s.risk_percent}%`],["Lot size",String(s.lot_size)],["Max positions / symbol",String(s.max_trades)],["Automated stop loss",s.automated_stop_loss?"On":"Off"],["Break-even",s.break_even_enabled?"On":"Off"]].map(([label,value])=><div key={label} className="flex items-start justify-between gap-4 rounded-lg border border-white/10 bg-white/[.03] px-3 py-2.5"><span className="text-[10px] font-semibold text-slate-400">{label}</span><span className="max-w-[65%] text-right text-[10px] font-bold text-white">{value}</span></div>)}</div></div>}
            </div>
            <div className="flex shrink-0 items-center justify-between gap-3 border-t border-white/10 bg-[#071426] p-3 sm:p-4"><button type="button" onClick={()=>wizardStep===0?setWizardOpen(false):setWizardStep(v=>v-1)} className="rounded-xl border border-white/10 px-4 py-3 text-[10px] font-bold text-slate-300">{wizardStep===0?"CANCEL":"BACK"}</button><button type="button" disabled={save.isPending || (wizardStep===0&&!s.pairs.length) || (wizardStep===3&&(s.risk_percent<0.01||s.risk_percent>100||s.lot_size<=0))} onClick={()=>{if(wizardStep<5){setWizardStep(v=>v+1);return;}saveAll();setWizardOpen(false);}} className="rounded-xl bg-gradient-to-r from-cyan-400 to-blue-600 px-5 py-3 text-[10px] font-black tracking-wider text-white disabled:opacity-40">{wizardStep===5?(save.isPending?"SAVING…":"SAVE MY EA SETUP"):"CONTINUE"}</button></div>
          </div>
        </div>, document.body
      )}
      {strategyModal && (
        <div className="fixed inset-0 z-[80] flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm" role="dialog" aria-modal="true" aria-labelledby="strategy-modal-title" onMouseDown={(event) => { if (event.target === event.currentTarget) setStrategyModal(null); }}>
          <div className="w-full max-w-md rounded-2xl border border-cyan-300/25 bg-slate-950 p-5 shadow-[0_20px_80px_-25px_rgba(34,211,238,.35)]">
            <div className="flex items-start justify-between gap-3">
              <div><p className="text-[9px] font-black uppercase tracking-[.2em] text-cyan-300">MOPSENTRY / STRATEGY SETUP</p><h2 id="strategy-modal-title" className="mt-2 text-xl font-black">{strategyModal === "trend" ? "Choose Trend mode" : "Rapid is coming soon"}</h2></div>
              <button type="button" onClick={() => setStrategyModal(null)} className="rounded-lg border border-white/10 px-2 py-1 text-xs text-muted-foreground">Close</button>
            </div>
            {strategyModal === "trend" ? <div className="mt-4 grid gap-2">
              <button type="button" onClick={() => { setS({ ...s, strategy: "trend", scalper_frequency: "standard" }); setStrategyModal(null); }} className={cn("rounded-xl border p-3 text-left", s.strategy === "trend" ? "border-cyan-300/50 bg-cyan-300/10" : "border-white/10 bg-white/[0.03]")}>
                <span className="flex items-center justify-between text-sm font-bold">Standard Trend <NewBadge /></span><span className="mt-1 block text-[10px] text-muted-foreground">Use the original Trend experience.</span>
              </button>
              <button type="button" onClick={() => { setS({ ...s, strategy: "scalper", scalper_frequency: "aggressive" }); setStrategyModal(null); }} className={cn("rounded-xl border p-3 text-left", s.strategy === "scalper" ? "border-violet-300/50 bg-violet-300/10" : "border-white/10 bg-white/[0.03]")}>
                <span className="flex items-center justify-between text-sm font-bold">Aggressive Trend <NewBadge /></span><span className="mt-1 block text-[10px] text-muted-foreground">Use the existing faster Trend engine.</span>
              </button>
            </div> : <div className="mt-4 rounded-xl border border-amber-300/20 bg-amber-300/[0.06] p-4"><span className="inline-flex rounded-full border border-amber-300/30 bg-amber-300/10 px-2 py-1 text-[9px] font-black text-amber-200">NEW · COMING SOON</span><p className="mt-3 text-xs leading-relaxed text-muted-foreground">Rapid is being developed as a separate strategy. It is not selectable yet, so it cannot accidentally send an unsupported setting to your EA.</p></div>}
          </div>
        </div>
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

function TimeButton({ active, onClick, children, tone = "blue" }: { active: boolean; onClick: () => void; children: React.ReactNode; tone?: "blue" | "cyan" }) {
  return (
    <button type="button" aria-pressed={active} onClick={onClick}
      className={cn("rounded-lg border px-2 py-2 text-xs font-bold transition-all",
        active
          ? tone === "cyan" ? "border-cyan-300/50 bg-cyan-300/15 text-cyan-100 shadow-[0_0_18px_-10px_rgba(34,211,238,.9)]" : "border-blue-300/40 bg-blue-300/10 text-blue-100"
          : "border-white/10 bg-black/10 text-muted-foreground hover:border-sky-300/30 hover:text-foreground")}>
      {children}
    </button>
  );
}

function SliderPanel({ title, value, suffix, min, max, step, current, onChange }: {
  title: string; value: string; suffix: string; min: number; max: number; step: number; current: number; onChange: (value: number) => void;
}) {
  return (
    <div className="rounded-xl border border-sky-300/15 bg-gradient-to-br from-sky-400/[0.06] to-violet-400/[0.035] p-3">
      <div className="mb-4 flex items-start justify-between gap-2">
        <div><p className="text-xs font-bold">{title}</p><p className="mt-0.5 text-[9px] font-semibold uppercase tracking-wider text-muted-foreground">{suffix}</p></div>
        <span className="num rounded-lg border border-sky-300/20 bg-sky-300/10 px-2 py-1 text-sm font-black text-sky-100">{value}</span>
      </div>
      <Slider min={min} max={max} step={step} value={[current]} onValueChange={([v]) => onChange(v ?? min)} />
    </div>
  );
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
