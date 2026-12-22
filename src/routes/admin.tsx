import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { apiGetUser, apiRequest } from "@/lib/mopsentry-api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { RobotSettings } from "@/lib/robot-settings";

type AdminUser = {
  id: string; name: string; email: string; role: string;
  vps_entitled: number; app_access_enabled: number; premium_enabled: number; premium_expires_at?: string | null;
  ea_status?: string | null; last_heartbeat?: string | null; ea_version?: string | null;
  trade_entries_today?: number | null; trade_counter_reset_epoch?: number | null;
  trade_counter_reset_ack_epoch?: number | null; max_daily_entries_account?: number | null;
};
type EADiagnostic = {
  event_id: string; severity: "INFO" | "WARN" | "ERROR"; code: string;
  symbol?: string | null; strategy?: string | null; message: string; created_at: string;
};
const PAIRS = ["XAUUSD", "US30", "NAS100", "GER30", "BTCUSD"];
const TIMEFRAMES = ["M1", "M5", "M15", "M30", "H1", "H4", "D1"];

export const Route = createFileRoute("/admin")({
  ssr: false,
  head: () => ({ meta: [{ title: "Account administration — MOPSENTRY" }] }),
  component: AdminPage,
});

function AdminPage() {
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [owner, setOwner] = useState(false);
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [editingUser, setEditingUser] = useState<AdminUser | null>(null);
  const [studentSettings, setStudentSettings] = useState<RobotSettings | null>(null);
  const [loadingSettings, setLoadingSettings] = useState(false);
  const [diagnosticsUser, setDiagnosticsUser] = useState<AdminUser | null>(null);
  const [diagnosticLogs, setDiagnosticLogs] = useState<EADiagnostic[]>([]);
  const [loadingDiagnostics, setLoadingDiagnostics] = useState(false);

  async function loadUsers() {
    const result = await apiRequest<{ users: AdminUser[] }>("/api/admin/users");
    setUsers(result.users ?? []);
  }

  useEffect(() => {
    let active = true;
    void (async () => {
      const user = await apiGetUser();
      if (!active) return;
      if (!user) { await navigate({ to: "/auth", replace: true }); return; }
      setEmail(user.email);
      try {
        const profile = await apiRequest<{ role: string }>("/api/profile");
        if (!active) return;
        const isOwner = profile.role === "owner";
        setOwner(isOwner);
        if (isOwner) await loadUsers();
      } catch (e) {
        if (active) setError(e instanceof Error ? e.message : "Could not load account permissions.");
      }
    })();
    return () => { active = false; };
  }, [navigate]);

  async function activateOwner(e: React.FormEvent) {
    e.preventDefault();
    if (!code.trim() || busy) return;
    setBusy(true); setError(""); setNotice("");
    try {
      await apiRequest("/api/admin/bootstrap", { method: "POST", body: JSON.stringify({ code: code.trim() }) });
      setOwner(true); setCode("");
      await loadUsers();
      setNotice("Owner access activated. You can now manage App Access and student settings.");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Owner activation failed.");
    } finally { setBusy(false); }
  }

  async function openDiagnostics(user: AdminUser) {
    setDiagnosticsUser(user); setDiagnosticLogs([]); setLoadingDiagnostics(true); setError("");
    try {
      const result = await apiRequest<{ logs: EADiagnostic[] }>("/api/admin/users/" + encodeURIComponent(user.id) + "/diagnostics");
      setDiagnosticLogs(result.logs ?? []);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load EA diagnostics.");
    } finally { setLoadingDiagnostics(false); }
  }

  async function resetTradeCounter(user: AdminUser) {
    if (busy || user.role === "owner") return;
    if (!window.confirm("Reset today's EA entry counter for " + user.email + "? This does not close positions or cancel pending orders.")) return;
    setBusy(true); setError(""); setNotice("");
    try {
      const result = await apiRequest<{ reset_epoch: number }>("/api/admin/users/" + encodeURIComponent(user.id) + "/reset-trade-counter", {
        method: "POST",
      });
      setUsers(rows => rows.map(row => row.id === user.id ? {
        ...row, trade_entries_today: 0, trade_counter_reset_epoch: result.reset_epoch,
      } : row));
      setNotice("Trade-counter reset requested for " + user.email + ". The EA will confirm it on its next check-in.");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not reset this customer's trade counter.");
    } finally { setBusy(false); }
  }

  async function togglePremium(user: AdminUser, timed = false) {
    if (busy || user.role === "owner") return;
    const enabled = Number(user.premium_enabled) !== 1;
    let expires_at: string | null = null;
    if (enabled && timed) {
      const entered = window.prompt("Enter Premium expiry date/time (for example 2027-01-31T23:59:00Z). Leave blank to cancel.");
      if (!entered) return;
      const parsed = Date.parse(entered);
      if (!Number.isFinite(parsed) || parsed <= Date.now()) { setError("Enter a valid future expiry date/time."); return; }
      expires_at = new Date(parsed).toISOString();
    }
    setBusy(true); setError(""); setNotice("");
    try {
      await apiRequest("/api/admin/premium", { method: "PATCH", body: JSON.stringify({ user_id: user.id, enabled, expires_at }) });
      setUsers(rows => rows.map(row => row.id === user.id ? { ...row, premium_enabled: enabled ? 1 : 0, premium_expires_at: enabled ? expires_at : null } : row));
      setNotice(`Premium Signals ${enabled ? (expires_at ? "granted until " + new Date(expires_at).toLocaleString() : "granted permanently") : "revoked"} for ${user.email}.`);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not update Premium Signals access.");
    } finally { setBusy(false); }
  }

  async function toggleAccess(user: AdminUser) {
    if (busy || user.role === "owner") return;
    const enabled = Number(user.app_access_enabled) !== 1;
    setBusy(true); setError(""); setNotice("");
    try {
      await apiRequest("/api/admin/access", { method: "PATCH", body: JSON.stringify({ user_id: user.id, enabled }) });
      setUsers(rows => rows.map(row => row.id === user.id ? { ...row, app_access_enabled: enabled ? 1 : 0 } : row));
      setNotice(`App Access ${enabled ? "enabled" : "revoked"} for ${user.email}.`);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not update App Access.");
    } finally { setBusy(false); }
  }

  async function openStudentSettings(user: AdminUser) {
    setEditingUser(user); setStudentSettings(null); setLoadingSettings(true); setError(""); setNotice("");
    try {
      const result = await apiRequest<{ settings: RobotSettings }>(`/api/admin/users/${encodeURIComponent(user.id)}/settings`);
      setStudentSettings(result.settings);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load this student's settings.");
    } finally { setLoadingSettings(false); }
  }

  function setStudent(patch: Partial<RobotSettings>) {
    setStudentSettings(current => current ? { ...current, ...patch } : current);
  }

  async function saveStudentSettings() {
    if (!editingUser || !studentSettings || busy) return;
    setBusy(true); setError(""); setNotice("");
    const {
      strategy, timeframe, higher_timeframe, scalper_frequency, trade_direction,
      bias_ma_type, scalper_strict_bias, maintenance_mode, lot_size, max_trades,
      max_daily_entries_account, stop_loss_range_percent, coordinator_poll_seconds,
      pairs, alerts_enabled, break_even_enabled, breakeven_trigger_points,
      breakeven_lock_in_points, ny_open_entry_method, ny_open_entry_offset_minutes,
      ny_open_direction_filter, ny_open_range_minutes, ny_open_max_entries,
      ny_open_stop_loss_points, ny_open_take_profit_points, ny_open_basket_target,
      ny_open_daily_loss_limit, ny_open_entry_window_minutes,
    } = studentSettings;
    try {
      const result = await apiRequest<{ settings: RobotSettings }>(`/api/admin/users/${encodeURIComponent(editingUser.id)}/settings`, {
        method: "PATCH",
        body: JSON.stringify({
          strategy, timeframe, higher_timeframe, scalper_frequency, trade_direction,
          bias_ma_type, scalper_strict_bias, maintenance_mode, lot_size, max_trades,
          max_daily_entries_account, stop_loss_range_percent, coordinator_poll_seconds,
          pairs, alerts_enabled, break_even_enabled, breakeven_trigger_points,
          breakeven_lock_in_points, ny_open_entry_method, ny_open_entry_offset_minutes,
          ny_open_direction_filter, ny_open_range_minutes, ny_open_max_entries,
          ny_open_stop_loss_points, ny_open_take_profit_points, ny_open_basket_target,
          ny_open_daily_loss_limit, ny_open_entry_window_minutes,
        }),
      });
      setStudentSettings(result.settings);
      setNotice(`Settings saved for ${editingUser.email}. The EA will receive them on its next check-in.`);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save student settings.");
    } finally { setBusy(false); }
  }

  const fieldClass = "mt-1 w-full rounded-lg border border-white/10 bg-[#080f1d] p-2 text-sm text-white";
  const labelClass = "block text-xs font-semibold text-slate-300";

  return (
    <main className="min-h-screen bg-[#070b14] px-5 py-10 text-white">
      <div className="mx-auto max-w-5xl">
        <Link to="/dashboard" className="text-xs font-bold tracking-widest text-cyan-300 hover:text-white">← BACK TO MOPSENTRY</Link>
        <p className="mt-8 text-[10px] font-black tracking-[0.25em] text-cyan-300">MOPSENTRY · ACCESS CONTROL</p>
        <h1 className="mt-2 text-3xl font-black">Account administration</h1>
        <p className="mt-2 text-sm text-slate-400">Signed in as {email || "…"}</p>

        {!owner ? (
          <form onSubmit={activateOwner} className="mt-8 space-y-4 rounded-2xl border border-blue-400/20 bg-[#0b1220] p-6">
            <h2 className="text-lg font-bold">Activate the first owner account</h2>
            <p className="text-sm leading-6 text-slate-400">This one-time setup is available only in the isolated staging environment. Enter the private owner setup code supplied by MOPSENTRY.</p>
            <Input type="password" value={code} onChange={e => setCode(e.target.value)} placeholder="Private owner setup code" autoComplete="off" disabled={busy}/>
            <Button type="submit" disabled={busy || !code.trim()}>{busy ? "Activating…" : "Activate owner access"}</Button>
          </form>
        ) : (
          <section className="mt-8 rounded-2xl border border-blue-400/20 bg-[#0b1220] p-6">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-lg font-bold">Registered accounts</h2>
              <Button variant="outline" size="sm" disabled={busy} onClick={() => void loadUsers()}>Refresh</Button>
            </div>
            <p className="mt-2 text-sm text-slate-400">Grant App Access and configure each student's EA settings. Student settings do not start the robot.</p>
            <div className="mt-5 divide-y divide-white/10">
              {users.map(user => {
                const enabled = Number(user.app_access_enabled) === 1;
                const heartbeat = user.last_heartbeat ? new Date(user.last_heartbeat).getTime() : 0;
                const connected = user.ea_status === "connected" && Date.now() - heartbeat >= 0 && Date.now() - heartbeat < 30000;
                return (
                  <div key={user.id} className="flex flex-wrap items-center justify-between gap-3 py-4">
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-bold">{user.name || user.email}</p>
                      <p className="truncate text-xs text-slate-400">{user.email}</p>
                      <p className={`mt-1 text-[10px] font-black tracking-wider ${enabled ? "text-emerald-300" : "text-amber-300"}`}>{user.role === "owner" ? "OWNER" : enabled ? "APP ACCESS ENABLED" : "APP ACCESS DISABLED"} · {connected ? "EA CONNECTED" : "EA OFFLINE"}</p>
                      <p className="mt-1 text-[10px] font-black tracking-wider text-cyan-200">{user.role === "owner" ? "PREMIUM SIGNALS · OWNER" : Number(user.premium_enabled) === 1 ? (user.premium_expires_at ? "PREMIUM UNTIL " + new Date(user.premium_expires_at).toLocaleDateString() : "PREMIUM SIGNALS · PERMANENT") : "PREMIUM SIGNALS · OFF"}</p>
                      {user.ea_version ? <p className="mt-1 text-[10px] text-slate-500">EA version {user.ea_version}</p> : null}
                      {user.role !== "owner" ? <p className="mt-1 text-[10px] text-cyan-200">Entries today: {user.trade_entries_today ?? 0}{Number(user.max_daily_entries_account) > 0 ? " / " + user.max_daily_entries_account : ""}{Number(user.trade_counter_reset_epoch) > Number(user.trade_counter_reset_ack_epoch) ? " · RESET WAITING FOR EA" : ""}</p> : null}
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <Button size="sm" variant="outline" disabled={busy || user.role === "owner"} onClick={() => void resetTradeCounter(user)}>Reset counter</Button>
                      <Button size="sm" variant="outline" disabled={busy || user.role === "owner"} onClick={() => void openDiagnostics(user)}>Expert logs</Button>
                      <Button size="sm" variant="outline" disabled={busy || user.role === "owner"} onClick={() => void openStudentSettings(user)}>Student settings</Button>
                      <Button size="sm" variant={enabled ? "outline" : "default"} disabled={busy || user.role === "owner"} onClick={() => void toggleAccess(user)}>
                        {user.role === "owner" ? "Owner" : enabled ? "Revoke" : "Grant"}
                      </Button>
                      <Button size="sm" variant={Number(user.premium_enabled) === 1 ? "outline" : "default"} disabled={busy || user.role === "owner"} onClick={() => void togglePremium(user)}>
                        {user.role === "owner" ? "Premium" : Number(user.premium_enabled) === 1 ? "Revoke Premium" : "Grant Premium"}
                      </Button>
                      {user.role !== "owner" && Number(user.premium_enabled) !== 1 ? <Button size="sm" variant="outline" disabled={busy} onClick={() => void togglePremium(user, true)}>Timed Premium</Button> : null}
                    </div>
                  </div>
                );
              })}
              {users.length === 0 ? <p className="py-5 text-sm text-slate-400">No registered accounts yet.</p> : null}
            </div>
          </section>
        )}

        {editingUser && owner && (
          <section className="mt-6 space-y-5 rounded-2xl border border-cyan-400/20 bg-[#0b1220] p-5 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div><p className="text-[10px] font-black tracking-[.2em] text-cyan-300">STUDENT CONFIGURATION</p><h2 className="mt-1 text-xl font-black">{editingUser.name || editingUser.email}</h2><p className="text-xs text-slate-400">{editingUser.email}</p></div>
              <Button variant="outline" size="sm" onClick={() => {setEditingUser(null);setStudentSettings(null);}}>Close</Button>
            </div>
            {loadingSettings || !studentSettings ? <p className="text-sm text-slate-400">Loading student settings…</p> : <>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                <label className={labelClass}>Strategy<select className={fieldClass} value={studentSettings.strategy} onChange={e=>setStudent({strategy:e.target.value as RobotSettings["strategy"]})}><option value="trend">Trend</option><option value="scalper">Scalper</option><option value="ny_open">NY Open</option></select></label>
                <label className={labelClass}>Entry timeframe<select className={fieldClass} value={studentSettings.timeframe} onChange={e=>setStudent({timeframe:e.target.value})}>{TIMEFRAMES.map(t=><option key={t}>{t}</option>)}</select></label>
                <label className={labelClass}>Higher timeframe<select className={fieldClass} value={studentSettings.higher_timeframe} onChange={e=>setStudent({higher_timeframe:e.target.value})}>{TIMEFRAMES.map(t=><option key={t}>{t}</option>)}</select></label>
                <label className={labelClass}>Scalper cadence<select className={fieldClass} value={studentSettings.scalper_frequency} onChange={e=>setStudent({scalper_frequency:e.target.value as "standard"|"aggressive"})}><option value="standard">Standard</option><option value="aggressive">Aggressive</option></select></label>
                {([
                  ["Lot size","lot_size",0.01,10,0.01],["Maximum active trades","max_trades",0,500,1],
                  ["Maximum daily entries","max_daily_entries_account",0,500,1],["Stop-loss range %","stop_loss_range_percent",1,100,0.5],
                  ["Break-even trigger points","breakeven_trigger_points",0,100000,10],["Break-even lock-in points","breakeven_lock_in_points",0,100000,5],
                  ["EA poll interval seconds","coordinator_poll_seconds",5,30,1],
                  ["NY opening range minutes","ny_open_range_minutes",1,30,1],["NY max entries","ny_open_max_entries",1,10,1],
                  ["NY stop loss points","ny_open_stop_loss_points",0,100000,1],["NY take profit points","ny_open_take_profit_points",0,100000,1],
                  ["NY basket target","ny_open_basket_target",0,1000000,1],["NY daily loss limit","ny_open_daily_loss_limit",0,1000000,1],
                  ["NY entry window minutes","ny_open_entry_window_minutes",1,60,1],
                ] as const).map(([label,key,min,max,step])=><label key={key} className={labelClass}>{label}<input className={fieldClass} type="number" min={min} max={max} step={step} value={Number(studentSettings[key])} onChange={e=>setStudent({[key]:Number(e.target.value)} as Partial<RobotSettings>)}/></label>)}
              </div>

              <section className="mb-4 rounded-xl border border-cyan-300/20 bg-cyan-400/[0.04] p-3">
                <p className="text-[10px] font-black tracking-[.18em] text-cyan-300">ADMIN-ONLY EXECUTION FILTERS</p>
                <p className="mt-1 text-xs text-slate-400">These rules are controlled by the administrator for this student's EA. The student cannot override them from Robot Controls.</p>
                <div className="mt-3 grid gap-3 sm:grid-cols-2">
                  <label className={labelClass}>Allowed trade direction<select className={fieldClass} value={studentSettings.trade_direction} onChange={e=>setStudent({trade_direction:e.target.value as RobotSettings["trade_direction"]})}><option value="auto">Follow HTF bias</option><option value="buy_only">Buy only</option><option value="sell_only">Sell only</option></select></label>
                  <label className={labelClass}>Bias moving average<select className={fieldClass} value={studentSettings.bias_ma_type} onChange={e=>setStudent({bias_ma_type:e.target.value as "ema"|"sma"})}><option value="ema">EMA 21/50</option><option value="sma">SMA 21/50</option></select></label>
                </div>
              </section>

              <div className="grid gap-3 sm:grid-cols-2">
                <label className={labelClass}>NY entry method<select className={fieldClass} value={studentSettings.ny_open_entry_method} onChange={e=>setStudent({ny_open_entry_method:e.target.value as "breakout"|"immediate"})}><option value="breakout">Opening-range breakout</option><option value="immediate">Immediate</option></select></label>
                <label className={labelClass}>NY entry offset<select className={fieldClass} value={studentSettings.ny_open_entry_offset_minutes} onChange={e=>setStudent({ny_open_entry_offset_minutes:Number(e.target.value) as 0|1|2})}><option value={0}>16:30 SAST</option><option value={1}>16:29 SAST</option><option value={2}>16:28 SAST</option></select></label>
                <label className={labelClass}>NY direction filter<select className={fieldClass} value={studentSettings.ny_open_direction_filter} onChange={e=>setStudent({ny_open_direction_filter:e.target.value as RobotSettings["ny_open_direction_filter"]})}><option value="htf">Higher timeframe</option><option value="buy_only">Buy only</option><option value="sell_only">Sell only</option></select></label>
              </div>

              <div className="flex flex-wrap gap-4 rounded-xl border border-white/10 bg-black/10 p-3">
                {([
                  ["App maintenance mode","maintenance_mode"],
                  ["Scalper strict bias","scalper_strict_bias"],
                  ["Break-even protection","break_even_enabled"],
                  ["Trading alerts","alerts_enabled"],
                ] as const).map(([label,key])=><label key={key} className="flex items-center gap-2 text-xs text-slate-300"><input type="checkbox" checked={Boolean(studentSettings[key])} onChange={e=>setStudent({[key]:e.target.checked} as Partial<RobotSettings>)}/>{label}</label>)}
              </div>

              <div className="rounded-xl border border-white/10 bg-black/10 p-3">
                <p className="mb-3 text-xs font-bold">Allowed trading instruments</p>
                <div className="flex flex-wrap gap-2">{PAIRS.map(pair=><button key={pair} type="button" onClick={()=>setStudent({pairs:studentSettings.pairs.includes(pair)?studentSettings.pairs.filter(p=>p!==pair):[...studentSettings.pairs,pair]})} className={`rounded-lg border px-3 py-2 text-xs font-bold ${studentSettings.pairs.includes(pair)?"border-cyan-300/40 bg-cyan-300/10 text-cyan-200":"border-white/10 text-slate-400"}`}>{pair}</button>)}</div>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-4">
                <p className="max-w-xl text-xs leading-5 text-slate-400">These settings belong to this student only. They are sent to the EA connected with this student's connection key. Saving settings does not start their robot.</p>
                <Button disabled={busy} onClick={()=>void saveStudentSettings()}>{busy?"Saving…":"Save student settings"}</Button>
              </div>
            </>}
          </section>
        )}

        {diagnosticsUser && owner && (
          <section className="mt-6 rounded-2xl border border-cyan-400/20 bg-[#0b1220] p-5 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-[10px] font-black tracking-[.2em] text-cyan-300">MT5 · EXPERT DIAGNOSTICS</p>
                <h2 className="mt-1 text-lg font-black">{diagnosticsUser.name || diagnosticsUser.email}</h2>
                <p className="text-xs text-slate-400">{diagnosticsUser.email} · Event-based EA logs</p>
              </div>
              <div className="flex gap-2">
                <Button size="sm" variant="outline" disabled={loadingDiagnostics} onClick={() => void openDiagnostics(diagnosticsUser)}>Refresh</Button>
                <Button size="sm" variant="outline" onClick={() => { setDiagnosticsUser(null); setDiagnosticLogs([]); }}>Close</Button>
              </div>
            </div>
            <p className="mt-3 text-xs leading-5 text-slate-400">These are diagnostic events from the EA, not just website activity. They explain entry blocks, pending-order attempts, broker rejections and counter resets.</p>
            {loadingDiagnostics ? <p className="mt-4 text-sm text-slate-400">Loading Expert logs…</p> : diagnosticLogs.length === 0 ? (
              <p className="mt-4 rounded-xl border border-white/10 bg-black/10 p-4 text-sm text-slate-400">No EA diagnostic events have arrived yet. The updated EA must be installed and connected before its Expert logs appear here.</p>
            ) : (
              <div className="mt-4 max-h-[460px] space-y-2 overflow-y-auto pr-1">
                {diagnosticLogs.map(log => (
                  <div key={log.event_id} className="rounded-xl border border-white/10 bg-black/10 p-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className={log.severity === "ERROR" ? "rounded px-2 py-1 text-[9px] font-black bg-rose-400/15 text-rose-200" : log.severity === "WARN" ? "rounded px-2 py-1 text-[9px] font-black bg-amber-400/15 text-amber-200" : "rounded px-2 py-1 text-[9px] font-black bg-cyan-400/10 text-cyan-200"}>{log.severity}</span>
                      <span className="text-[10px] font-bold tracking-wide text-slate-300">{log.code}</span>
                      <span className="ml-auto text-[10px] text-slate-500">{new Date(log.created_at).toLocaleString()}</span>
                    </div>
                    <p className="mt-2 text-xs leading-5 text-slate-100">{log.message}</p>
                    <p className="mt-1 text-[10px] uppercase tracking-wide text-slate-500">{[log.symbol, log.strategy?.replaceAll("_", " ")].filter(Boolean).join(" · ") || "MT5 EA"}</p>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {notice ? <p role="status" className="mt-5 rounded-xl border border-emerald-400/20 bg-emerald-400/5 p-4 text-sm text-emerald-200">{notice}</p> : null}
        {error ? <p role="alert" className="mt-5 rounded-xl border border-rose-400/20 bg-rose-400/5 p-4 text-sm text-rose-200">{error}</p> : null}
      </div>
    </main>
  );
}
