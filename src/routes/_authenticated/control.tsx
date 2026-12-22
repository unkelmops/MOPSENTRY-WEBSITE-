import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { igniteApp } from "@/lib/ignite";
import { useMutation, useQuery, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useRef, useState } from "react";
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

function nyOpenSastLabel(minutesBeforeOpen: number) {
  const now = new Date();
  const ny = new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(now);
  const hour = Number(ny.find((part) => part.type === "hour")?.value ?? 0);
  const minute = Number(ny.find((part) => part.type === "minute")?.value ?? 0);
  const utcMinutes = now.getUTCHours() * 60 + now.getUTCMinutes();
  let nyOffsetMinutes = hour * 60 + minute - utcMinutes;
  if (nyOffsetMinutes > 720) nyOffsetMinutes -= 1440;
  if (nyOffsetMinutes < -720) nyOffsetMinutes += 1440;
  let sastMinutes = 9 * 60 + 30 + 120 - nyOffsetMinutes - minutesBeforeOpen;
  sastMinutes = ((sastMinutes % 1440) + 1440) % 1440;
  return `${String(Math.floor(sastMinutes / 60)).padStart(2, "0")}:${String(sastMinutes % 60).padStart(2, "0")} SAST`;
}

const pairLabels: Record<string, string> = {
  XAUUSD: "XAUUSD · Gold",
  US30: "US30 · Dow Jones",
  NAS100: "NAS100 / US100 · Nasdaq 100",
  BTCUSD: "BTCUSD · Bitcoin",
  GER30: "GER30 · German 30",
};

const strategies: Array<{ id: RobotSettings["strategy"]; label: string; description: string; detail: string; orderComment: string; icon: typeof Activity; tone: "cyan" | "violet" | "blue" }> = [
  {
    id: "trend",
    label: "Trend",
    description: "Immediate Fibonacci OTE entries with trend filtering. Entries are only executed inside the 61.8%–79% OTE zone.",
    detail: "Immediate execution when a valid direction and OTE entry are present; no candle-close wait.",
    orderComment: "MOPSENTRY - TREND",
    icon: Activity,
    tone: "cyan",
  },
  {
    id: "scalper",
    label: "Scalper",
    description: "More responsive Fibonacci OTE entries, evaluated continuously for valid opportunities.",
    detail: "Evaluates on every tick; entries remain strictly inside the 61.8%–79% OTE zone and respect trade limits.",
    orderComment: "MOPSENTRY - SCALPER",
    icon: Waves,
    tone: "violet",
  },
  {
    id: "ny_open",
    label: "NY Open",
    description: "New York cash-open volatility strategy with opening-range breakout confirmation.",
    detail: "Waits for the configured New York opening window and confirms a range break before entry.",
    orderComment: "MOPSENTRY - NY OPEN",
    icon: Layers3,
    tone: "blue",
  },
] as const;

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
    s.trade_direction !== savedSettings.trade_direction ||
    s.bias_ma_type !== savedSettings.bias_ma_type ||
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
    s.ny_open_entry_method !== savedSettings.ny_open_entry_method ||
    s.ny_open_entry_offset_minutes !== savedSettings.ny_open_entry_offset_minutes ||
    s.ny_open_direction_filter !== savedSettings.ny_open_direction_filter ||
    s.ny_open_range_minutes !== savedSettings.ny_open_range_minutes ||
    s.ny_open_max_entries !== savedSettings.ny_open_max_entries ||
    Number(s.ny_open_stop_loss_points) !== Number(savedSettings.ny_open_stop_loss_points) ||
    Number(s.ny_open_take_profit_points) !== Number(savedSettings.ny_open_take_profit_points) ||
    Number(s.ny_open_basket_target) !== Number(savedSettings.ny_open_basket_target) ||
    Number(s.ny_open_daily_loss_limit) !== Number(savedSettings.ny_open_daily_loss_limit) ||
    s.ny_open_entry_window_minutes !== savedSettings.ny_open_entry_window_minutes ||
    s.alerts_enabled !== savedSettings.alerts_enabled ||
    JSON.stringify(s.pairs) !== JSON.stringify(savedSettings.pairs);

  const heartbeatAt = account?.last_heartbeat ? new Date(account.last_heartbeat).getTime() : 0;
  const connectionReady = account?.status === "connected" && Number.isFinite(heartbeatAt) && Date.now() - heartbeatAt >= 0 && Date.now() - heartbeatAt < 30_000;
  // Fall back to the Trend card if a saved strategy value is unknown.
  const selectedStrategy = strategies.find((st) => st.id === s.strategy) ?? strategies[0]!;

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
        scalper_frequency: s.scalper_frequency,
        trade_direction: s.trade_direction,
        bias_ma_type: s.bias_ma_type,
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
        ny_open_entry_method: s.ny_open_entry_method,
        ny_open_entry_offset_minutes: s.ny_open_entry_offset_minutes,
        ny_open_direction_filter: s.ny_open_direction_filter,
        ny_open_range_minutes: s.ny_open_range_minutes,
        ny_open_max_entries: s.ny_open_max_entries,
        ny_open_stop_loss_points: s.ny_open_stop_loss_points,
        ny_open_take_profit_points: s.ny_open_take_profit_points,
        ny_open_basket_target: s.ny_open_basket_target,
        ny_open_daily_loss_limit: s.ny_open_daily_loss_limit,
        ny_open_entry_window_minutes: s.ny_open_entry_window_minutes,
      },
      { onSuccess: () => toast.success("Settings saved. You can now press Start.") },
    );

  return (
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

      {activePanel === "setup" && <>
      <div className="grid items-stretch gap-3 lg:grid-cols-2">
        <Section title="Strategy engine" value={selectedStrategy.label} icon={Layers3} accent="violet">
          <div className="grid grid-cols-3 gap-2">
            {strategies.map((st) => {
              const Icon = st.icon;
              const active = s.strategy === st.id;
              return (
                <button key={st.id} type="button" onClick={() => setS({ ...s, strategy: st.id })} aria-pressed={active}
                  className={cn(
                    "group relative min-h-[112px] overflow-hidden rounded-xl border p-3 text-left transition-all",
                    active
                      ? st.tone === "cyan" ? "border-cyan-300/50 bg-cyan-400/[0.12] shadow-[0_0_25px_-15px_rgba(34,211,238,.8)]"
                        : st.tone === "violet" ? "border-violet-300/50 bg-violet-400/[0.12] shadow-[0_0_25px_-15px_rgba(167,139,250,.8)]"
                        : "border-amber-300/50 bg-amber-400/[0.12] shadow-[0_0_25px_-15px_rgba(251,191,36,.7)]"
                      : "border-white/10 bg-black/10 hover:border-sky-300/30 hover:bg-sky-300/[0.04]",
                  )}>
                  <Icon className={cn("mb-3 h-5 w-5", st.tone === "cyan" ? "text-cyan-300" : st.tone === "violet" ? "text-violet-300" : "text-amber-300")} />
                  <span className="block text-xs font-bold">{st.label}</span>
                  <span className={cn("mt-1 block text-[9px] uppercase tracking-wider", active ? "text-sky-200" : "text-muted-foreground")}>{active ? "Selected" : "Select mode"}</span>
                </button>
              );
            })}
          </div>
          <div className="mt-3 rounded-xl border border-violet-300/15 bg-gradient-to-r from-violet-400/[0.08] to-cyan-400/[0.04] p-3">
            <p className="text-xs font-semibold">{selectedStrategy.description}</p>
            <p className="mt-1 text-[11px] text-muted-foreground">{selectedStrategy.detail}</p>
            <p className="mt-2 font-mono text-[10px] text-cyan-300">{selectedStrategy.orderComment}</p>
          </div>
        </Section>

        {s.strategy === "ny_open" && (
          <Section title="NY Open Volatility" value={s.ny_open_entry_method === "breakout" ? "Breakout" : "Immediate"} icon={Waves} accent="blue">
            <p className="mb-3 text-[11px] text-muted-foreground">New York Stock Exchange opening bell · automatically follows America/New_York daylight-saving time.</p>
            <div className="grid grid-cols-3 gap-2">
              {([{value:2,label:nyOpenSastLabel(2)},{value:1,label:nyOpenSastLabel(1)},{value:0,label:nyOpenSastLabel(0)}] as const).map((o) => (
                <TimeButton key={o.value} active={s.ny_open_entry_offset_minutes === o.value} onClick={() => setS({...s,ny_open_entry_offset_minutes:o.value})}>{o.label}</TimeButton>
              ))}
            </div>
            <p className="mt-2 text-[10px] text-muted-foreground">The displayed South African times automatically follow New York daylight-saving changes.</p>
            <label className="mt-3 block text-xs font-semibold">Entry method</label>
            <select className="mt-1 w-full rounded-lg border border-white/10 bg-black/20 p-2 text-sm" value={s.ny_open_entry_method} onChange={(e) => setS({...s,ny_open_entry_method:e.target.value as "breakout"|"immediate"})}>
              <option value="breakout">Opening-range breakout confirmation</option><option value="immediate">Immediate entry at selected time</option>
            </select>
            <label className="mt-3 block text-xs font-semibold">Direction</label>
            <select className="mt-1 w-full rounded-lg border border-white/10 bg-black/20 p-2 text-sm" value={s.ny_open_direction_filter} onChange={(e) => setS({...s,ny_open_direction_filter:e.target.value as "htf"|"buy_only"|"sell_only"})}>
              <option value="htf">Follow higher-timeframe bias</option><option value="buy_only">Buy only</option><option value="sell_only">Sell only</option>
            </select>
            <div className="mt-3 grid grid-cols-2 gap-3">
              {([
                ["Opening range (minutes)","ny_open_range_minutes",s.ny_open_range_minutes,1,30],
                ["Maximum entries","ny_open_max_entries",s.ny_open_max_entries,1,10],
                ["Stop loss (points)","ny_open_stop_loss_points",s.ny_open_stop_loss_points,0,100000],
                ["Take profit (points)","ny_open_take_profit_points",s.ny_open_take_profit_points,0,100000],
                ["Basket target (account currency)","ny_open_basket_target",s.ny_open_basket_target,0,1000000],
                ["Daily loss limit (account currency)","ny_open_daily_loss_limit",s.ny_open_daily_loss_limit,0,1000000],
                ["Entry window (minutes)","ny_open_entry_window_minutes",s.ny_open_entry_window_minutes,1,60],
              ] as const).map(([label,key,value,min,max]) => (
                <label key={key} className="block text-xs font-semibold">{label}
                  <input type="number" min={min} max={max} value={value} onChange={(e) => setS({...s,[key]:Number(e.target.value)} as RobotSettings)} className="mt-1 w-full rounded-lg border border-white/10 bg-black/20 p-2 text-sm" />
                </label>
              ))}
            </div>
            <p className="mt-3 text-[10px] text-amber-200">The EA blocks NY Open entries unless stop loss, take profit and a daily loss limit are all set above zero.</p>
          </Section>
        )}

        <Section title="Timeframe matrix" value={`${s.timeframe} / ${s.higher_timeframe}`} icon={Activity} accent="cyan">
          <div className="rounded-xl border border-cyan-300/20 bg-cyan-400/[0.045] p-3">
            <div className="mb-3 flex items-center justify-between gap-2">
              <div>
                <p className="text-xs font-bold text-cyan-200">Higher timeframe · HTF bias</p>
                <p className="mt-0.5 text-[10px] text-muted-foreground">Trend filter</p>
              </div>
              <span className="rounded-md border border-cyan-300/20 bg-cyan-300/10 px-2 py-1 text-[9px] font-bold tracking-wider text-cyan-200">HTF FILTER</span>
            </div>
            <div className="grid grid-cols-3 gap-2">
              {HIGHER_TIMEFRAMES.map((timeframe) => (
                <TimeButton key={timeframe} active={s.higher_timeframe === timeframe} onClick={() => setS({ ...s, higher_timeframe: timeframe })} tone="cyan">{timeframe}</TimeButton>
              ))}
            </div>
          </div>
          <div className="mt-3 rounded-xl border border-blue-300/15 bg-blue-400/[0.035] p-3">
            <p className="text-xs font-bold text-blue-200">Requested timeframe</p>
            <p className="mb-3 mt-0.5 text-[10px] text-muted-foreground">Entry timeframe</p>
            <div className="grid grid-cols-4 gap-2">
              {TIMEFRAMES.map((timeframe) => (
                <TimeButton key={timeframe} active={s.timeframe === timeframe} onClick={() => setS({ ...s, timeframe })}>{timeframe}</TimeButton>
              ))}
            </div>
          </div>
          <p className="mt-3 text-[10px] leading-relaxed text-muted-foreground">Saved to the EA on its next check-in.</p>
        </Section>
      </div>

      <Section title="EA execution filters" value="2 filters" icon={ShieldCheck} accent="cyan">
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="rounded-xl border border-white/10 bg-black/10 p-3">
            <p className="text-xs font-semibold">Trade direction</p>
            <p className="mt-1 text-[10px] text-muted-foreground">Choose which side the EA is allowed to trade.</p>
            <div className="mt-3 grid grid-cols-1 gap-2">
              {([{value:"auto",label:"Follow HTF bias"},{value:"buy_only",label:"Buy only"},{value:"sell_only",label:"Sell only"}] as const).map((option) => (
                <button key={option.value} type="button" aria-pressed={s.trade_direction === option.value} onClick={() => setS({...s,trade_direction:option.value})}
                  className={cn("rounded-lg border px-3 py-2 text-left text-xs font-semibold transition-colors",s.trade_direction === option.value ? "border-cyan-300/50 bg-cyan-400/10 text-cyan-200" : "border-white/10 text-muted-foreground hover:border-cyan-300/30")}>{option.label}</button>
              ))}
            </div>
          </div>
          <div className="rounded-xl border border-white/10 bg-black/10 p-3">
            <p className="text-xs font-semibold">Trend filter</p>
            <p className="mt-1 text-[10px] text-muted-foreground">Select the moving-average method used for the bias check.</p>
            <div className="mt-3 grid grid-cols-2 gap-2">
              {([{value:"ema",label:"EMA 21 / 50"},{value:"sma",label:"SMA 21 / 50"}] as const).map((option) => (
                <button key={option.value} type="button" aria-pressed={s.bias_ma_type === option.value} onClick={() => setS({...s,bias_ma_type:option.value})}
                  className={cn("rounded-lg border px-3 py-2 text-xs font-semibold transition-colors",s.bias_ma_type === option.value ? "border-cyan-300/50 bg-cyan-400/10 text-cyan-200" : "border-white/10 text-muted-foreground hover:border-cyan-300/30")}>{option.label}</button>
              ))}
            </div>
          </div>
        </div>
      </Section>

      {s.strategy === "scalper" && (
        <Section title="Scalper settings" value={s.scalper_frequency === "aggressive" ? "Aggressive" : "Standard"} icon={Waves} accent="violet">
          <p className="mb-3 text-[10px] text-muted-foreground">These settings apply only while the Scalper strategy is selected.</p>
          <div className="grid grid-cols-2 gap-2">
            {([{value:"standard",label:"Standard",description:"Evaluate on a new bar"},{value:"aggressive",label:"Aggressive",description:"Recheck every tick"}] as const).map((option) => (
              <button key={option.value} type="button" aria-pressed={s.scalper_frequency === option.value} onClick={() => setS({...s,scalper_frequency:option.value})}
                className={cn("rounded-xl border p-3 text-left transition-colors",s.scalper_frequency === option.value ? "border-violet-300/50 bg-violet-400/10 text-violet-200" : "border-white/10 text-muted-foreground hover:border-violet-300/30")}>
                <span className="block text-xs font-bold">{option.label}</span><span className="mt-1 block text-[10px]">{option.description}</span>
              </button>
            ))}
          </div>
          <div className="mt-3 flex items-center justify-between rounded-xl border border-white/10 bg-black/10 p-3">
            <div><p className="text-xs font-semibold">Strict bias</p><p className="text-[10px] text-muted-foreground">Requires EMA direction, slope and candle agreement.</p></div>
            <Switch checked={s.scalper_strict_bias} onCheckedChange={(v) => setS({...s,scalper_strict_bias:v})}/>
          </div>
        </Section>
      )}

      </>}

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
          <p className="mt-2 text-[10px] leading-relaxed text-muted-foreground">Choose 1–10 entries per symbol. The EA spaces Fibonacci entries evenly inside the 61.8%–79% OTE zone. This is not an account-wide trade cap.</p>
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
          <div><p className="text-xs font-bold">Automated Stop Loss</p><p className="mt-0.5 text-[10px] text-muted-foreground">When enabled, MOPSENTRY places the stop loss at your selected MT5-point distance and targets the most recent confirmed swing high or swing low for Trend and Scalper.</p></div>
          <Switch checked={s.automated_stop_loss} onCheckedChange={(enabled) => setS({ ...s, automated_stop_loss: enabled })} />
        </div>
        {s.automated_stop_loss ? <div className="mt-4"><SliderPanel title="Stop-loss distance" value={String(s.stop_loss_points)} suffix="MT5 POINTS · TP = SWING HIGH / LOW" min={10} max={10000} step={10} current={Number(s.stop_loss_points)} onChange={(v) => setS({...s,stop_loss_points:v})}/><p className="mt-2 text-[10px] text-muted-foreground">This stop distance applies to Trend and Scalper entries. NY Open keeps its separate NY strategy stop-loss and take-profit settings.</p></div> : <p className="mt-3 text-[10px] leading-relaxed text-amber-200">Manual mode: the EA will submit new trades without an SL or TP and will not move existing stops. You must manage both manually in MT5.</p>}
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
