import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { ArrowLeft, ArrowRight, CheckCircle2, ShieldCheck, Zap } from "lucide-react";
import { Button } from "@/components/ui/button";
import { apiGetUser, apiRequest } from "@/lib/mopsentry-api";

export const Route = createFileRoute("/event-trading")({
  head: () => ({ meta: [{ title: "Event Trading — MOPSENTRY" }, { name: "description", content: "Configure independent MOPSENTRY economic event trading." }] }),
  component: EventTradingPage,
});

const eventOptions = [
  ["CPI", "US CPI / Core CPI"], ["NFP", "Non-Farm Payrolls"], ["ADP", "ADP Employment"],
  ["UNEMPLOYMENT", "Unemployment Rate"], ["FOMC", "FOMC Rate Decision"], ["FED_SPEECH", "Federal Reserve Speeches · context only"],
  ["GDP", "US GDP"], ["PCE", "PCE Inflation"], ["RETAIL_SALES", "Retail Sales"],
  ["JOBLESS_CLAIMS", "Jobless Claims"], ["PMI", "PMI"],
] as const;
const instruments = ["XAUUSD", "NAS100", "US30", "BTCUSD"] as const;
type Instrument = typeof instruments[number];
type EventType = typeof eventOptions[number][0];
type Settings = { enabled: boolean; event_types: EventType[]; symbol: Instrument; entry_seconds_before: number; full_margin: boolean; lot_size: number; position_count: number; profit_target: number; breakeven_trigger: number; breakeven_buffer: number };
const defaults: Settings = { enabled: false, event_types: [], symbol: "XAUUSD", entry_seconds_before: 20, full_margin: false, lot_size: 0.01, position_count: 1, profit_target: 0, breakeven_trigger: 0, breakeven_buffer: 0 };

function EventTradingPage() {
  const [settings, setSettings] = useState<Settings>(defaults);
  const [step, setStep] = useState(0);
  const [ready, setReady] = useState(false);
  const [access, setAccess] = useState(false);
  const [active, setActive] = useState(false);
  const [eaReady, setEaReady] = useState(false);
  const [eaVersion, setEaVersion] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    let mounted = true;
    void (async () => {
      try {
        const user = await apiGetUser();
        if (!user) { window.location.assign("/auth"); return; }
        const [accessResult, configResult] = await Promise.all([
          apiRequest<{ enabled: boolean }>("/api/access"),
          apiRequest<{ settings: Partial<Settings> & { ea_version?: string | null; ea_connected?: boolean } }>("/api/event-trading"),
        ]);
        if (!mounted) return;
        setAccess(Boolean(accessResult.enabled));
        const saved = configResult.settings;
        setSettings({ ...defaults, ...saved, event_types: saved.event_types?.length ? saved.event_types : defaults.event_types });
        setActive(Boolean(saved.enabled));
        setEaVersion(saved.ea_version || null);
        setEaReady(Boolean(saved.ea_connected && Number(saved.ea_version) >= 1.96));
      } catch (e) {
        if (mounted) setError(e instanceof Error ? e.message : "Could not load Event Trading settings.");
      } finally { if (mounted) setReady(true); }
    })();
    return () => { mounted = false; };
  }, []);

  const update = (patch: Partial<Settings>) => setSettings(current => ({ ...current, ...patch }));
  const toggleEvent = (event: EventType) => update({ event_types: settings.event_types.includes(event) ? settings.event_types.filter(x => x !== event) : [...settings.event_types, event] });
  const next = () => { setError(""); setStep(current => Math.min(5, current + 1)); };
  const back = () => { setError(""); setStep(current => Math.max(0, current - 1)); };

  const activate = async () => {
    setSaving(true); setError(""); setNotice("");
    try {
      const result = await apiRequest<{ ok: boolean; settings: Settings }>("/api/event-trading", {
        method: "PUT", body: JSON.stringify({ ...settings, enabled: true, lot_size: settings.full_margin ? 0.01 : settings.lot_size, position_count: settings.full_margin ? 1 : settings.position_count }),
      });
      setSettings({ ...settings, ...result.settings });
      setActive(true);
      setNotice("Event Trading configuration saved and activation request accepted. The EA must be running, authorised and updated with the supporting build before any event orders can execute.");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not activate Event Trading.");
    } finally { setSaving(false); }
  };

  const deactivate = async () => {
    setSaving(true); setError(""); setNotice("");
    try {
      await apiRequest("/api/event-trading", { method: "PUT", body: JSON.stringify({ ...settings, enabled: false }) });
      setActive(false);
      setNotice("Event Trading has been switched off. Existing event positions remain managed by the EA until closed.");
    } catch (e) { setError(e instanceof Error ? e.message : "Could not switch Event Trading off."); }
    finally { setSaving(false); }
  };

  const saveDraft = async () => {
    setSaving(true); setError(""); setNotice("");
    try {
      await apiRequest("/api/event-trading", { method: "PUT", body: JSON.stringify({ ...settings, enabled: false }) });
      setActive(false);
      setNotice("Your Event Trading settings are saved but inactive. Install and connect EA v1.96 or later, then return here to activate.");
    } catch (e) { setError(e instanceof Error ? e.message : "Could not save Event Trading settings."); }
    finally { setSaving(false); }
  };

  const titles = ["Choose events", "Choose instrument", "Entry settings", "Profit target", "Breakeven protection", "Review & activate"];
  const canContinue = step === 0 ? settings.event_types.length > 0 : step === 2 ? Number.isInteger(settings.entry_seconds_before) && settings.entry_seconds_before >= 1 && settings.entry_seconds_before <= 300 && (settings.full_margin || (Number.isFinite(settings.lot_size) && settings.lot_size >= 0.01 && settings.lot_size <= 100 && Number.isInteger(settings.position_count) && settings.position_count >= 1 && settings.position_count <= 10)) : step === 3 ? Number.isFinite(settings.profit_target) && settings.profit_target > 0 : step === 4 ? Number.isFinite(settings.breakeven_trigger) && settings.breakeven_trigger > 0 && Number.isFinite(settings.breakeven_buffer) && settings.breakeven_buffer >= 0 : true;

  return (
    <main className="min-h-screen bg-[#070b14] px-4 py-6 text-white sm:px-8">
      <div className="mx-auto max-w-3xl">
        <header className="flex items-center justify-between gap-3">
          <Link to="/dashboard" className="inline-flex items-center gap-2 text-sm font-semibold text-slate-300 hover:text-white"><ArrowLeft className="h-4 w-4" /> Dashboard</Link>
          <span className="text-[10px] font-black tracking-[.2em] text-cyan-300">MOPSENTRY / EVENT TRADING</span>
        </header>
        <div className="mt-9">
          <p className="text-xs font-black uppercase tracking-[.22em] text-cyan-300">Independent strategy</p>
          <h1 className="mt-2 text-3xl font-black tracking-tight sm:text-4xl">Event Trading</h1>
          <p className="mt-3 text-sm leading-6 text-slate-400">Configure forecast-led entries around selected high-impact USD events. This strategy has its own settings and trade management; it does not replace Trend, Scalper or NY Open.</p>
        </div>
        <div className="mt-7 rounded-2xl border border-cyan-300/15 bg-[#0b1422] p-4 sm:p-6">
          <div className="flex items-center justify-between gap-3"><span className="text-xs font-bold text-cyan-200">STEP {step + 1} OF 6</span><span className="text-xs text-slate-500">{Math.round((step + 1) / 6 * 100)}%</span></div>
          <div className="mt-3 flex gap-1.5">{titles.map((title, index) => <span key={title} className={`h-1.5 flex-1 rounded-full ${index <= step ? "bg-cyan-300" : "bg-white/10"}`} />)}</div>
          <h2 className="mt-6 text-xl font-black">{titles[step]}</h2>
          {!ready ? <p className="mt-5 text-sm text-slate-400">Loading your account and Event Trading settings…</p> : (
            <>
              {step === 0 ? <><p className="mt-3 text-xs leading-5 text-slate-400">The EA only considers events with a verified future release time and usable previous and forecast values. For inflation, payroll, growth, sales, rates and PMI, a higher forecast than previous is treated as USD bullish; for unemployment and jobless claims, higher is treated as USD bearish. Fed speeches are context-only and are not auto-traded because the current model has no reliable numeric direction rule for speech tone. If selected releases at the same timestamp produce opposing USD biases, that release is skipped rather than forcing a direction. If simultaneous selected releases give conflicting USD directions, that release is skipped rather than guessed.</p><div className="mt-5 grid gap-2 sm:grid-cols-2">{eventOptions.map(([value, label]) => <label key={value} className={`flex cursor-pointer items-center gap-3 rounded-xl border p-3 text-sm ${settings.event_types.includes(value) ? "border-cyan-300/40 bg-cyan-300/[.08] text-white" : "border-white/10 bg-white/[.025] text-slate-300"}`}><input type="checkbox" checked={settings.event_types.includes(value)} onChange={() => toggleEvent(value)} className="h-4 w-4 accent-cyan-300" />{label}</label>)}</div></> : null}
              {step === 1 ? <><p className="mt-3 text-xs leading-5 text-slate-400">The current forecast model treats a stronger USD bias as SELL and a weaker USD bias as BUY for the selected instrument. This is a directional model, not a guarantee of how the market will react.</p><div className="mt-5 grid grid-cols-2 gap-3">{instruments.map(symbol => <button key={symbol} type="button" onClick={() => update({ symbol })} className={`rounded-xl border p-5 text-left ${settings.symbol === symbol ? "border-cyan-300/50 bg-cyan-300/10" : "border-white/10 bg-white/[.025]"}`}><span className="text-lg font-black">{symbol}</span><span className="mt-1 block text-xs text-slate-400">Single instrument for each selected event</span></button>)}</div></> : null}
              {step === 2 ? <div className="mt-5 space-y-5">
                <label className="block text-sm text-slate-300">Entry countdown before the scheduled release (seconds)<input type="number" min="1" max="300" value={settings.entry_seconds_before} onChange={e => update({ entry_seconds_before: Number(e.target.value) })} className="mt-2 w-full rounded-xl border border-white/15 bg-[#070b14] px-4 py-3 text-white" /><span className="mt-1 block text-xs text-slate-500">Choose when the EA should enter before the event, for example 60, 30, 20 or 10 seconds. If the exact entry window is missed, the event should be skipped rather than entered late.</span></label>
                <label className="flex items-start gap-3 rounded-xl border border-cyan-300/20 bg-cyan-300/[.06] p-4"><input type="checkbox" checked={settings.full_margin} onChange={e => update({ full_margin: e.target.checked })} className="mt-1 h-4 w-4 accent-cyan-300" /><span><strong className="block text-sm">Full Margin</strong><span className="mt-1 block text-xs leading-5 text-slate-400">Uses fixed 0.01 lots per position and keeps attempting entries in the same direction until MT5 reports insufficient free margin or the broker rejects an order. Broker limits still apply.</span></span></label>
                {!settings.full_margin ? <div className="grid gap-3 sm:grid-cols-2"><label className="text-sm text-slate-300">Lot size per position<input type="number" min="0.01" step="0.01" value={settings.lot_size} onChange={e => update({ lot_size: Number(e.target.value) })} className="mt-2 w-full rounded-xl border border-white/15 bg-[#070b14] px-4 py-3" /></label><label className="text-sm text-slate-300">Number of positions<input type="number" min="1" max="10" step="1" value={settings.position_count} onChange={e => update({ position_count: Number(e.target.value) })} className="mt-2 w-full rounded-xl border border-white/15 bg-[#070b14] px-4 py-3" /></label></div> : <p className="rounded-xl border border-white/10 bg-white/[.03] p-4 text-sm text-cyan-100">Full Margin selected · 0.01 lots per position · normal lot and position-count controls are disabled.</p>}
                <p className="text-xs text-amber-200/80">No maximum-spread filter is used to reject an otherwise valid event entry. Actual spread, slippage and broker rejections must still be logged.</p><p className="text-xs leading-5 text-slate-500">On netting accounts, the EA skips an event if another strategy or event already has a position or pending order on the selected instrument. This prevents separate strategies from being merged into one unmanageable position.</p>
              </div> : null}
              {step === 3 ? <label className="mt-5 block text-sm text-slate-300">Combined floating-profit target ({'account currency'})<input type="number" min="0.01" step="0.01" value={settings.profit_target} onChange={e => update({ profit_target: Number(e.target.value) })} className="mt-2 w-full rounded-xl border border-white/15 bg-[#070b14] px-4 py-3" /><span className="mt-2 block text-xs text-slate-500">When this event's positions reach this combined floating profit, the EA closes that event batch only.</span></label> : null}
              {step === 4 ? <div className="mt-5 space-y-4"><label className="block text-sm text-slate-300">Activate breakeven when combined floating profit reaches<input type="number" min="0.01" step="0.01" value={settings.breakeven_trigger} onChange={e => update({ breakeven_trigger: Number(e.target.value) })} className="mt-2 w-full rounded-xl border border-white/15 bg-[#070b14] px-4 py-3" /></label><label className="block text-sm text-slate-300">Profit-lock buffer beyond each entry (points)<input type="number" min="0" step="0.01" value={settings.breakeven_buffer} onChange={e => update({ breakeven_buffer: Number(e.target.value) })} className="mt-2 w-full rounded-xl border border-white/15 bg-[#070b14] px-4 py-3" /></label><p className="text-xs leading-5 text-slate-500">The trigger is based on combined event-batch floating profit. Each position receives its own breakeven stop; the buffer is measured in price points. Zero means pure breakeven.</p></div> : null}
              {step === 5 ? <><div className={`mt-4 rounded-xl border p-3 text-xs ${eaReady ? "border-emerald-300/20 bg-emerald-300/[.06] text-emerald-100" : "border-amber-300/20 bg-amber-300/[.06] text-amber-100"}`}><strong>{eaReady ? "EA READY" : "EA UPDATE REQUIRED"}</strong><p className="mt-1 leading-5">{eaReady ? `Connected EA version ${eaVersion} is reporting a fresh heartbeat.` : `Latest reported EA: ${eaVersion || "not connected"}. Activation is locked until EA v1.96 or later is installed and sends a fresh heartbeat. You can save this setup as inactive now.`}</p></div><div className="mt-5 space-y-3 rounded-xl border border-white/10 bg-white/[.03] p-4 text-sm"><div className="flex justify-between gap-3"><span className="text-slate-400">Events</span><strong className="text-right">{settings.event_types.map(x => eventOptions.find(y => y[0] === x)?.[1]).join(", ")}</strong></div><div className="flex justify-between gap-3"><span className="text-slate-400">Instrument</span><strong>{settings.symbol}</strong></div><div className="flex justify-between gap-3"><span className="text-slate-400">Entry timing</span><strong>{settings.entry_seconds_before}s before release</strong></div><div className="flex justify-between gap-3"><span className="text-slate-400">Sizing</span><strong>{settings.full_margin ? "Full Margin · fixed 0.01 lots" : `${settings.position_count} × ${settings.lot_size} lots`}</strong></div><div className="flex justify-between gap-3"><span className="text-slate-400">Profit target</span><strong>{settings.profit_target.toLocaleString()} account currency</strong></div><div className="flex justify-between gap-3"><span className="text-slate-400">Breakeven trigger</span><strong>{settings.breakeven_trigger.toLocaleString()}</strong></div><div className="flex justify-between gap-3"><span className="text-slate-400">Profit-lock buffer</span><strong>{settings.breakeven_buffer.toLocaleString()}</strong></div><p className="border-t border-white/10 pt-3 text-xs leading-5 text-amber-100">Activation is a request to the EA. No live trade can be assumed until the EA build supports Event Trading, the account is authorised, and MT5 accepts the orders. This setup does not yet have an event-specific maximum-loss cap or initial stop-loss; the batch can draw down until broker margin controls or manual closure.</p></div></> : null}
              {error ? <p role="alert" className="mt-4 rounded-xl border border-rose-300/20 bg-rose-300/10 p-3 text-sm text-rose-200">{error}</p> : null}
              {notice ? <p role="status" className="mt-4 rounded-xl border border-emerald-300/20 bg-emerald-300/[.06] p-3 text-sm text-emerald-100">{notice}</p> : null}
              {!access ? <p className="mt-4 rounded-xl border border-amber-300/20 bg-amber-300/[.06] p-3 text-xs leading-5 text-amber-100">App Access is not enabled for this account. You can review the setup, but the server will not activate Event Trading until access is granted.</p> : null}
            </>
          )}
          <div className="mt-7 flex flex-wrap justify-between gap-3 border-t border-white/10 pt-5">
            <Button type="button" variant="outline" onClick={step === 0 ? () => window.location.assign("/dashboard") : back} className="border-white/15 bg-white/5 text-white">{step === 0 ? "CLOSE" : "BACK"}</Button>
            {step < 5 ? <Button type="button" disabled={!ready || !canContinue} onClick={next} className="bg-blue-500 text-white hover:bg-blue-400">NEXT <ArrowRight className="ml-2 h-4 w-4" /></Button> : <div className="flex flex-wrap gap-2">{active ? <Button type="button" disabled={saving} variant="outline" onClick={deactivate} className="border-rose-300/25 bg-rose-300/10 text-rose-100">DEACTIVATE</Button> : null}{eaReady ? <Button type="button" disabled={!ready || saving || !access || settings.event_types.length === 0} onClick={activate} className="bg-blue-500 text-white hover:bg-blue-400">{saving ? "SAVING…" : active ? "UPDATE & ACTIVATE" : "CONFIRM & ACTIVATE"}</Button> : <Button type="button" disabled={!ready || saving || settings.event_types.length === 0} onClick={saveDraft} className="bg-blue-500 text-white hover:bg-blue-400">{saving ? "SAVING…" : "SAVE INACTIVE SETTINGS"}</Button>}</div>}
          </div>
        </div>
        <div className="mt-5 flex items-start gap-3 rounded-xl border border-white/10 bg-white/[.025] p-4 text-xs leading-5 text-slate-400"><Zap className="mt-0.5 h-4 w-4 shrink-0 text-cyan-300" /><p>Event forecasts can be revised or missing, and market reactions can differ from the forecast. If the event time or a validated event interpretation is unavailable, the EA should skip that event instead of guessing.</p></div>
      </div>
    </main>
  );
}
