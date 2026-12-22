import { connect } from "cloudflare:sockets";

const CORS = {
  "Access-Control-Allow-Origin": "https://mopsentry-website.pages.dev",
  "Access-Control-Allow-Headers": "content-type, authorization, x-client-info, apikey",
  "Access-Control-Allow-Methods": "POST, PATCH, DELETE, OPTIONS, GET",
  "Cache-Control": "no-store",
};

function json(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS, "Content-Type": "application/json; charset=utf-8" },
  });
}

function finite(value) {
  const n = typeof value === "number" ? value : Number(value);
  return Number.isFinite(n) ? n : null;
}

function normalizeTrades(value) {
  if (!Array.isArray(value)) return [];
  return value.slice(0, 100).flatMap((trade) => {
    if (!trade || typeof trade !== "object" || typeof trade.symbol !== "string") return [];
    const side = trade.side === "SELL" || trade.type === "SELL" ? "SELL" : "BUY";
    const lots = finite(trade.lots ?? trade.volume);
    const open = finite(trade.open_price);
    const profit = finite(trade.profit);
    if (!lots || lots <= 0 || open === null || profit === null) return [];
    const item = {
      symbol: trade.symbol.slice(0, 20),
      side,
      lots,
      open_price: open,
      profit,
    };
    if (Number.isSafeInteger(trade.ticket) && trade.ticket > 0) item.ticket = trade.ticket;
    const current = finite(trade.current_price);
    if (current !== null) item.current_price = current;
    return [item];
  });
}

function normalizePending(value) {
  if (!Array.isArray(value)) return [];
  const allowed = new Set(["BUY_LIMIT", "SELL_LIMIT", "BUY_STOP", "SELL_STOP", "BUY_STOP_LIMIT", "SELL_STOP_LIMIT"]);
  return value.slice(0, 100).flatMap((order) => {
    if (!order || typeof order !== "object" || typeof order.symbol !== "string" || !allowed.has(order.type)) return [];
    const volume = finite(order.volume);
    const entry = finite(order.entry_price);
    if (!volume || volume <= 0 || entry === null || !Number.isSafeInteger(order.ticket)) return [];
    const item = {
      ticket: order.ticket,
      symbol: order.symbol.slice(0, 20),
      type: order.type,
      volume,
      entry_price: entry,
    };
    const sl = finite(order.sl);
    const tp = finite(order.tp);
    if (sl !== null) item.sl = sl;
    if (tp !== null) item.tp = tp;
    if (typeof order.expiration === "string") item.expiration = order.expiration.slice(0, 64);
    return [item];
  });
}

function parsePairs(value) {
  if (Array.isArray(value)) return value;
  if (typeof value === "string") {
    try {
      const parsed = JSON.parse(value);
      if (Array.isArray(parsed)) return parsed;
    } catch {}
  }
  return ["XAUUSD"];
}

async function logCommandStatus(db, userId, commandId, command, status, now) {
  const statusLabel = status.toUpperCase().replaceAll("_", " ");
  await db.prepare(`
    INSERT INTO mopsentry_activity_log (id, user_id, event_type, status, message, details, created_at)
    VALUES (?, ?, 'robot_command_status', ?, ?, ?, ?)
  `).bind(
    crypto.randomUUID(),
    userId,
    status === "confirmed" ? "acknowledged" : "failed",
    `${command} command status: ${statusLabel}`,
    JSON.stringify({ command_id: commandId, command, command_status: status }),
    now
  ).run();
}

function settingsPayload(row) {
  const s = row || {};
  const enabled = Number(s.break_even_enabled) === 1;
  const triggerPoints = finite(s.breakeven_trigger_points) ?? 300;
  const lockInPoints = finite(s.breakeven_lock_in_points) ?? 30;
  return {
    is_running: Number(s.is_running) === 1,
    maintenance_mode: Number(s.maintenance_mode) === 1,
    strategy: s.strategy || "trend",
    timeframe: s.timeframe || "M5",
    higher_timeframe: s.higher_timeframe || "H4",
    scalper_frequency: s.scalper_frequency === "aggressive" ? "aggressive" : "standard",
    trade_direction: ["auto", "buy_only", "sell_only"].includes(s.trade_direction) ? s.trade_direction : "auto",
    bias_ma_type: s.bias_ma_type === "sma" ? "sma" : "ema",
    scalper_strict_bias: s.scalper_strict_bias === undefined ? true : Number(s.scalper_strict_bias) === 1,
    lot_size: finite(s.lot_size) ?? 0.10,
    risk_percent: finite(s.risk_percent) ?? 1.0,
    max_trades: Math.max(1, Math.min(10, Math.round(finite(s.max_trades) || 3))), // Per-symbol OTE entry count (1-10).
    max_daily_entries_account: 0, // Account-wide daily entry cap is disabled.
    automated_stop_loss: s.automated_stop_loss === undefined ? true : Number(s.automated_stop_loss) === 1,
    stop_loss_points: finite(s.stop_loss_points) ?? 300,
    coordinator_poll_seconds: Number.isInteger(Number(s.coordinator_poll_seconds)) ? Number(s.coordinator_poll_seconds) : 10,
    pairs: parsePairs(s.pairs),
    alerts_enabled: s.alerts_enabled === undefined ? true : Number(s.alerts_enabled) === 1,
    break_even_enabled: enabled,
    breakeven_enabled: enabled,
    break_even_trigger: finite(s.break_even_trigger) ?? 10,
    breakeven_trigger_points: triggerPoints,
    breakeven_lock_in_points: lockInPoints,
    breakeven_buffer: lockInPoints,
    breakeven_profit_target: triggerPoints,
    ny_open_entry_method: s.ny_open_entry_method || "breakout",
    ny_open_entry_offset_minutes: Number(s.ny_open_entry_offset_minutes) || 0,
    ny_open_direction_filter: s.ny_open_direction_filter || "htf",
    ny_open_range_minutes: Number(s.ny_open_range_minutes) || 5,
    ny_open_max_entries: Number(s.ny_open_max_entries) || 1,
    ny_open_stop_loss_points: finite(s.ny_open_stop_loss_points) ?? 0,
    ny_open_take_profit_points: finite(s.ny_open_take_profit_points) ?? 0,
    ny_open_basket_target: finite(s.ny_open_basket_target) ?? 0,
    ny_open_daily_loss_limit: finite(s.ny_open_daily_loss_limit) ?? 0,
    ny_open_entry_window_minutes: Number(s.ny_open_entry_window_minutes) || 15,
  };
}

const ROBOT_SETTING_COLUMNS = {
  is_running: "is_running",
  maintenance_mode: "maintenance_mode",
  lot_size: "lot_size",
  risk_percent: "risk_percent",
  max_trades: "max_trades",
  max_daily_entries_account: "max_daily_entries_account",
  strategy: "strategy",
  pairs: "pairs",
  alerts_enabled: "alerts_enabled",
  timeframe: "timeframe",
  higher_timeframe: "higher_timeframe",
  scalper_frequency: "scalper_frequency",
  trade_direction: "trade_direction",
  bias_ma_type: "bias_ma_type",
  scalper_strict_bias: "scalper_strict_bias",
  automated_stop_loss: "automated_stop_loss",
  stop_loss_points: "stop_loss_points",
  coordinator_poll_seconds: "coordinator_poll_seconds",
  break_even_enabled: "break_even_enabled",
  break_even_trigger: "break_even_trigger",
  breakeven_trigger_points: "breakeven_trigger_points",
  breakeven_lock_in_points: "breakeven_lock_in_points",
  ny_open_entry_method: "ny_open_entry_method",
  ny_open_entry_offset_minutes: "ny_open_entry_offset_minutes",
  ny_open_direction_filter: "ny_open_direction_filter",
  ny_open_range_minutes: "ny_open_range_minutes",
  ny_open_max_entries: "ny_open_max_entries",
  ny_open_stop_loss_points: "ny_open_stop_loss_points",
  ny_open_take_profit_points: "ny_open_take_profit_points",
  ny_open_basket_target: "ny_open_basket_target",
  ny_open_daily_loss_limit: "ny_open_daily_loss_limit",
  ny_open_entry_window_minutes: "ny_open_entry_window_minutes",
};

async function persistRobotSettings(db, userId, patch, allowRun = true, allowAdminFilters = false) {
  if (!patch || typeof patch !== "object" || Array.isArray(patch)) return { error: "bad_input", status: 400 };
  if (!allowRun && Object.hasOwn(patch, "is_running")) return { error: "student_run_state_locked", status: 400 };
  if (!allowAdminFilters && (Object.hasOwn(patch, "trade_direction") || Object.hasOwn(patch, "bias_ma_type"))) return { error: "admin_only_execution_filters", status: 403 };
  const entries = Object.entries(ROBOT_SETTING_COLUMNS).filter(([key]) => Object.hasOwn(patch, key));
  if (!entries.length) return { error: "empty_settings", status: 400 };
  const frames = ["M1", "M5", "M15", "M30", "H1", "H4", "D1"];
  const bools = ["is_running", "maintenance_mode", "alerts_enabled", "break_even_enabled", "scalper_strict_bias", "automated_stop_loss"];
  const numbers = ["lot_size", "risk_percent", "break_even_trigger", "breakeven_trigger_points", "breakeven_lock_in_points", "stop_loss_points", "ny_open_stop_loss_points", "ny_open_take_profit_points", "ny_open_basket_target", "ny_open_daily_loss_limit"];
  const integers = ["max_trades", "max_daily_entries_account", "coordinator_poll_seconds", "ny_open_entry_offset_minutes", "ny_open_range_minutes", "ny_open_max_entries", "ny_open_entry_window_minutes"];
  for (const [key] of entries) {
    const value = patch[key];
    if (bools.includes(key) && typeof value !== "boolean") return { error: "invalid_" + key, status: 400 };
    if (numbers.includes(key) && (!Number.isFinite(Number(value)) || Number(value) < 0)) return { error: "invalid_" + key, status: 400 };
    if (integers.includes(key) && !Number.isInteger(Number(value))) return { error: "invalid_" + key, status: 400 };
  }
  if (patch.max_trades !== undefined && (Number(patch.max_trades) < 0 || Number(patch.max_trades) > 500)) return { error: "invalid_max_trades", status: 400 };
  if (patch.max_daily_entries_account !== undefined && (Number(patch.max_daily_entries_account) < 0 || Number(patch.max_daily_entries_account) > 500)) return { error: "invalid_max_daily_entries_account", status: 400 };
  if (patch.lot_size !== undefined && Number(patch.lot_size) <= 0) return { error: "invalid_lot_size", status: 400 };
  if (patch.risk_percent !== undefined && (Number(patch.risk_percent) < 0.01 || Number(patch.risk_percent) > 100)) return { error: "invalid_risk_percent", status: 400 };
  if (patch.stop_loss_points !== undefined && (Number(patch.stop_loss_points) < 1 || Number(patch.stop_loss_points) > 10000000)) return { error: "invalid_stop_loss_points", status: 400 };
  if (patch.coordinator_poll_seconds !== undefined && (Number(patch.coordinator_poll_seconds) < 5 || Number(patch.coordinator_poll_seconds) > 30)) return { error: "invalid_coordinator_poll_seconds", status: 400 };
  if (patch.strategy !== undefined && !["trend", "scalper", "grid", "ny_open"].includes(patch.strategy)) return { error: "invalid_strategy", status: 400 };
  if (patch.timeframe !== undefined && !frames.includes(patch.timeframe)) return { error: "invalid_timeframe", status: 400 };
  if (patch.higher_timeframe !== undefined && !frames.includes(patch.higher_timeframe)) return { error: "invalid_higher_timeframe", status: 400 };
  if (patch.scalper_frequency !== undefined && !["standard", "aggressive"].includes(patch.scalper_frequency)) return { error: "invalid_scalper_frequency", status: 400 };
  if (patch.trade_direction !== undefined && !["auto", "buy_only", "sell_only"].includes(patch.trade_direction)) return { error: "invalid_trade_direction", status: 400 };
  if (patch.bias_ma_type !== undefined && !["ema", "sma"].includes(patch.bias_ma_type)) return { error: "invalid_bias_ma_type", status: 400 };
  if (patch.ny_open_entry_method !== undefined && !["breakout", "immediate"].includes(patch.ny_open_entry_method)) return { error: "invalid_ny_open_entry_method", status: 400 };
  if (patch.ny_open_entry_offset_minutes !== undefined && ![0, 1, 2].includes(Number(patch.ny_open_entry_offset_minutes))) return { error: "invalid_ny_open_entry_offset_minutes", status: 400 };
  if (patch.ny_open_direction_filter !== undefined && !["htf", "buy_only", "sell_only"].includes(patch.ny_open_direction_filter)) return { error: "invalid_ny_open_direction_filter", status: 400 };
  if (patch.pairs !== undefined && (!Array.isArray(patch.pairs) || patch.pairs.length < 1 || patch.pairs.length > 5 || patch.pairs.some(p => typeof p !== "string" || p.length > 20))) return { error: "invalid_pairs", status: 400 };
  const values = entries.map(([key]) => key === "pairs" ? JSON.stringify(patch[key]) : (bools.includes(key) ? (patch[key] ? 1 : 0) : patch[key]));
  const setSql = entries.map(([key]) => ROBOT_SETTING_COLUMNS[key] + "=?").join(",");
  await db.prepare("UPDATE robot_settings SET " + setSql + ",updated_at=? WHERE user_id=?").bind(...values, new Date().toISOString(), userId).run();
  const current = await db.prepare("SELECT * FROM robot_settings WHERE user_id=? LIMIT 1").bind(userId).first();
  return { settings: settingsPayload(current) };
}


function getSeriesKey(eventId) {
  const separator = eventId.lastIndexOf(".");
  return separator > 0 ? eventId.slice(0, separator) : eventId;
}

function safeCalendarText(value, max = 200) {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

async function handleFundamentalHistory(request, env) {
  if (request.method !== "POST") {
    return json({ error: "method_not_allowed" }, 405);
  }

  const db = env.DB;
  const now = new Date();
  const nowIso = now.toISOString();
  const lockCutoff = new Date(now.getTime() - 4 * 60 * 1000).toISOString();

  // Claim the 10-minute refresh window atomically. Only one caller refreshes
  // the external calendar; all other callers read the cached D1 history.
  const syncLock = await db.prepare(
    "UPDATE fundamental_sync_state SET last_synced_at = ? WHERE id = 'usd-high-impact' AND last_synced_at < ? RETURNING id"
  ).bind(nowIso, lockCutoff).first();

  if (syncLock) {
    try {
      const response = await fetch(
        "https://showmytrades.com/api/public/calendar/v1?currency=USD&impact=high&days=30",
        { headers: { Accept: "application/json" }, signal: AbortSignal.timeout(10000) }
      );
      if (!response.ok) throw new Error("calendar_unavailable");

      const calendar = await response.json();
      if (!calendar || !Array.isArray(calendar.events)) throw new Error("invalid_calendar_response");

      const rows = calendar.events
        .filter((event) =>
          event && typeof event.id === "string" && event.id.length > 0 &&
          event.currency === "USD" && event.impact === "high"
        )
        .slice(0, 500)
        .map((event) => ({
          event_id: safeCalendarText(event.id, 160),
          series_key: getSeriesKey(safeCalendarText(event.id, 160)),
          title: safeCalendarText(event.title, 200) || "USD economic release",
          event_time: safeCalendarText(event.time, 64) || nowIso,
          period: safeCalendarText(event.period, 80) || null,
          previous_value: safeCalendarText(event.previous, 80),
          forecast_value: safeCalendarText(event.forecast, 80),
          actual_value: safeCalendarText(event.actual, 80),
          event_status: safeCalendarText(event.status, 40) || "scheduled",
          last_seen_at: nowIso,
        }))
        .filter((event) => event.event_id);

      const statements = rows.map((event) => db.prepare(`
        INSERT INTO fundamental_event_history (
          event_id, series_key, currency, impact, title, event_time, period,
          previous_value, forecast_value, actual_value, event_status, last_seen_at,
          actual_recorded_at, updated_at
        ) VALUES (?, ?, 'USD', 'high', ?, ?, ?, ?, ?, ?, ?, ?,
          CASE WHEN ? <> '' THEN ? ELSE NULL END, ?)
        ON CONFLICT(event_id) DO UPDATE SET
          series_key = excluded.series_key,
          currency = excluded.currency,
          impact = excluded.impact,
          title = excluded.title,
          event_time = excluded.event_time,
          period = excluded.period,
          previous_value = excluded.previous_value,
          forecast_value = excluded.forecast_value,
          actual_value = excluded.actual_value,
          event_status = excluded.event_status,
          last_seen_at = excluded.last_seen_at,
          actual_recorded_at = CASE
            WHEN fundamental_event_history.actual_value = '' AND excluded.actual_value <> ''
            THEN excluded.actual_recorded_at
            ELSE fundamental_event_history.actual_recorded_at
          END,
          updated_at = excluded.updated_at
      `).bind(
        event.event_id, event.series_key, event.title, event.event_time, event.period,
        event.previous_value, event.forecast_value, event.actual_value, event.event_status,
        event.last_seen_at, event.actual_value, nowIso, nowIso
      ));

      for (let offset = 0; offset < statements.length; offset += 50) {
        const batch = await db.batch(statements.slice(offset, offset + 50));
        if (batch.some((result) => !result.success)) throw new Error("history_store_unavailable");
      }
    } catch (error) {
      console.error("MOPSENTRY calendar refresh failed", error);
      // Release the lock immediately so the next request can retry.
      await db.prepare(
        "UPDATE fundamental_sync_state SET last_synced_at = ? WHERE id = 'usd-high-impact'"
      ).bind(new Date(Date.now() - 11 * 60 * 1000).toISOString()).run();
      const message = error instanceof Error ? error.message : "fundamental_history_unavailable";
      const status = message === "calendar_unavailable" || message === "invalid_calendar_response" ? 502 : 500;
      return json({ error: message }, status);
    }
  }

  const [syncState, history] = await Promise.all([
    db.prepare("SELECT last_synced_at FROM fundamental_sync_state WHERE id = 'usd-high-impact' LIMIT 1").first(),
    db.prepare(`
      SELECT event_id, series_key, title, event_time, period,
        previous_value, forecast_value, actual_value, last_seen_at
      FROM fundamental_event_history
      WHERE currency = 'USD'
      ORDER BY event_time DESC
      LIMIT 500
    `).all(),
  ]);

  if (!history.success) return json({ error: "history_read_unavailable" }, 500);
  if (!syncState) return json({ error: "history_sync_state_unavailable" }, 500);

  return new Response(JSON.stringify({
    events: history.results || [],
    fetched_at: syncState.last_synced_at,
    source: "ShowMyTrades economic calendar",
  }), {
    headers: {
      ...CORS,
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "private, max-age=60",
    },
  });
}

async function handleEADiagnostic(request, env) {
  if (request.method !== "POST") return json({ ok: false, error: "method_not_allowed" }, 405);
  let body;
  try { body = await request.json(); } catch { return json({ ok: false, error: "bad_json" }, 400); }
  if (!body || typeof body !== "object" || Array.isArray(body)) return json({ ok: false, error: "bad_input" }, 400);
  const key = typeof body.key === "string" ? body.key : "";
  const eventId = typeof body.event_id === "string" ? body.event_id.slice(0, 100) : "";
  const severity = ["INFO", "WARN", "ERROR"].includes(body.severity) ? body.severity : "INFO";
  const code = typeof body.code === "string" ? body.code.trim().slice(0, 80) : "";
  const symbol = typeof body.symbol === "string" ? body.symbol.trim().slice(0, 30) : "";
  const strategy = typeof body.strategy === "string" ? body.strategy.trim().slice(0, 30) : "";
  const message = typeof body.message === "string" ? body.message.trim().slice(0, 500) : "";
  if (key.length < 12 || key.length > 80 || eventId.length < 8 || !code || !message)
    return json({ ok: false, error: "invalid_diagnostic" }, 400);
  const account = await env.DB.prepare("SELECT user_id FROM trading_accounts WHERE connection_key=? LIMIT 1").bind(key).first();
  if (!account) return json({ ok: false, error: "unknown_key" }, 401);

  // Suppress routine INFO chatter that repeats continuously while the EA is
  // waiting for a valid setup. Keep actionable trade and error events.
  const routineInfoCodes = new Set([
    "SYMBOL_TRADE_LIMIT",
    "OTE_MARKET_ENTRY_ZONE",
    "FIB_LEVEL_ALREADY_IN_USE",
    "FIB_LEVEL_NOT_PENDING_ELIGIBLE",
  ]);
  if (severity === "INFO" && routineInfoCodes.has(code))
    return json({ ok: true, stored: false, reason: "routine_diagnostic" });

  // Repeated broker/setup warnings are useful, but only store one per
  // user + code + symbol + strategy per minute.
  const throttledCodes = new Set([
    "BROKER_PRICE_DISTANCE",
    "SETUP_RISK_PREFLIGHT_FAILED",
    "FIB_PROTECTION_INVALID",
  ]);
  const now = new Date().toISOString();
  if (throttledCodes.has(code)) {
    const cutoff = new Date(Date.now() - 60_000).toISOString();
    const admitted = await env.DB.prepare(`
      INSERT INTO ea_diagnostic_throttle (user_id, code, symbol, strategy, last_logged_at)
      VALUES (?, ?, ?, ?, ?)
      ON CONFLICT(user_id, code, symbol, strategy) DO UPDATE
        SET last_logged_at = excluded.last_logged_at
      WHERE ea_diagnostic_throttle.last_logged_at <= ?
      RETURNING code
    `).bind(account.user_id, code, symbol, strategy, now, cutoff).first();
    if (!admitted) return json({ ok: true, stored: false, reason: "diagnostic_rate_limited" });
  }

  const result = await env.DB.prepare(`
    INSERT OR IGNORE INTO ea_diagnostic_logs
      (id, user_id, event_id, severity, code, symbol, strategy, message, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).bind(crypto.randomUUID(), account.user_id, eventId, severity, code, symbol, strategy, message, now).run();
  if (!result.success) return json({ ok: false, error: "diagnostic_store_unavailable" }, 500);
  return json({ ok: true });
}

function eventTypeForTitle(title) {
  const value = String(title || "").toLowerCase();
  if (/consumer price index|\bcpi\b|core cpi/.test(value)) return "CPI";
  if (/non.?farm payroll|payroll employment/.test(value)) return "NFP";
  if (/adp .*employment|employment change.*adp/.test(value)) return "ADP";
  if (/unemployment rate/.test(value)) return "UNEMPLOYMENT";
  if (/federal funds rate|fed funds rate|interest rate decision|target rate/.test(value)) return "FOMC";
  if (/federal reserve.*(?:speech|speaks?)|fed chair.*(?:speech|speaks?)|fomc member.*(?:speech|speaks?)/.test(value)) return "FED_SPEECH";
  if (/gross domestic product|\bgdp\b/.test(value)) return "GDP";
  if (/pce price|personal consumption expenditure/.test(value)) return "PCE";
  if (/retail sales|personal spending/.test(value)) return "RETAIL_SALES";
  if (/initial jobless claims|continuing jobless claims|unemployment claims/.test(value)) return "JOBLESS_CLAIMS";
  if (/pmi|purchasing managers|manufacturing index|services index/.test(value)) return "PMI";
  return "";
}

function parseEventNumber(raw) {
  const text = String(raw || "").trim().replace(/,/g, "").replace(/[$€£%\s]/g, "");
  const match = text.match(/^([+-]?\d+(?:\.\d+)?)([KMB])?$/i);
  if (!match) return null;
  const scale = match[2]?.toUpperCase();
  const value = Number(match[1]) * (scale === "K" ? 1e3 : scale === "M" ? 1e6 : scale === "B" ? 1e9 : 1);
  return Number.isFinite(value) ? value : null;
}

function eventUsdDirection(title, previousRaw, forecastRaw) {
  const type = eventTypeForTitle(title);
  if (!type || type === "FED_SPEECH") return null;
  const previous = parseEventNumber(previousRaw);
  const forecast = parseEventNumber(forecastRaw);
  if (previous === null || forecast === null || previous === forecast) return null;
  const higherIsUsdBullish = type === "UNEMPLOYMENT" || type === "JOBLESS_CLAIMS" ? false : true;
  return (forecast > previous) === higherIsUsdBullish ? "bullish" : "bearish";
}

async function buildEventTradingPayload(db, account, accessEnabled, nowIso) {
  const enabled = Number(account.event_trading_enabled) === 1 && accessEnabled;
  const config = {
    enabled,
    symbol: typeof account.event_trading_symbol === "string" ? account.event_trading_symbol : "XAUUSD",
    entry_seconds_before: Math.max(1, Math.min(300, Number(account.event_trading_entry_seconds_before) || 20)),
    full_margin: Number(account.event_trading_full_margin) === 1,
    lot_size: Number(account.event_trading_full_margin) === 1 ? 0.01 : Math.max(0.01, Number(account.event_trading_lot_size) || 0.01),
    position_count: Math.max(1, Math.min(10, Number(account.event_trading_position_count) || 1)),
    profit_target: Math.max(0, Number(account.event_trading_profit_target) || 0),
    breakeven_trigger: Math.max(0, Number(account.event_trading_breakeven_trigger) || 0),
    breakeven_buffer: Math.max(0, Number(account.event_trading_breakeven_buffer) || 0),
  };
  if (!enabled) return { ...config, event_id: "", event_ts: 0, event_title: "", direction: "" };
  let selectedTypes = [];
  try { selectedTypes = JSON.parse(account.event_trading_types || "[]"); } catch {}
  if (!Array.isArray(selectedTypes) || !selectedTypes.length) return { ...config, enabled: false, event_id: "", event_ts: 0, event_title: "", direction: "" };
  const rows = await db.prepare(`
    SELECT event_id, title, event_time, previous_value, forecast_value, actual_value
    FROM fundamental_event_history
    WHERE currency='USD' AND impact='high' AND event_time>? AND event_time<=?
      AND last_seen_at>? AND previous_value<>'' AND forecast_value<>'' AND (actual_value='' OR actual_value='—')
    ORDER BY event_time ASC LIMIT 60
  `).bind(nowIso, new Date(Date.now() + 30 * 86400000).toISOString(), new Date(Date.now() - 20 * 60 * 1000).toISOString()).all();
  const candidates = (rows.results || [])
    .map(event => ({
      event,
      timestamp: Date.parse(event.event_time),
      direction: eventUsdDirection(event.title, event.previous_value, event.forecast_value),
      type: eventTypeForTitle(event.title),
    }))
    .filter(item => selectedTypes.includes(item.type) && item.direction && Number.isFinite(item.timestamp) && item.timestamp > Date.now())
    .sort((a, b) => a.timestamp - b.timestamp);
  let selected = null;
  let usdDirection = null;
  for (let index = 0; index < candidates.length;) {
    const groupTime = candidates[index].timestamp;
    const group = [];
    while (index < candidates.length && candidates[index].timestamp === groupTime) {
      group.push(candidates[index]);
      index++;
    }
    const directions = new Set(group.map(item => item.direction));
    // If simultaneous selected releases point in opposite USD directions,
    // do not guess which release should dominate the event trade.
    if (directions.size !== 1) continue;
    selected = group[0].event;
    usdDirection = group[0].direction;
    break;
  }
  if (!selected) return { ...config, event_id: "", event_ts: 0, event_title: "", direction: "" };
  // For the selected USD-quoted instruments, a stronger USD bias is treated as
  // downward pressure and a weaker USD bias as upward pressure.
  return {
    ...config,
    event_id: selected.event_id,
    event_ts: Math.floor(new Date(selected.event_time).getTime() / 1000),
    event_title: selected.title,
    usd_direction: usdDirection,
    direction: usdDirection === "bullish" ? "sell" : "buy",
  };
}

async function handleCheckin(request, env) {
  if (request.method !== "POST") return json({ ok: false, error: "method_not_allowed" }, 405);
  let body;
  try {
    body = await request.json();
  } catch {
    return json({ ok: false, error: "bad_json" }, 400);
  }

  if (!body || typeof body !== "object" || Array.isArray(body)) return json({ ok: false, error: "bad_input" }, 400);
  const balance = finite(body.balance);
  const equity = finite(body.equity);
  const key = body.key;
  const accountCurrency =
    typeof body?.account_currency === "string" && /^[A-Za-z]{3}$/.test(body.account_currency)
      ? body.account_currency.toUpperCase()
      : null;

  if (typeof key !== "string" || key.length < 12 || key.length > 80 || balance === null || equity === null) {
    return json({ ok: false, error: "bad_input" }, 400);
  }

  const db = env.DB;
  // Fetch the account, access entitlement, and robot settings together.
  // These values are all needed for every heartbeat; joining them avoids two
  // extra D1 reads on every 5–10 second coordinator check-in.
  const account = await db
    .prepare(`
      SELECT
        a.id AS account_id,
        a.user_id AS account_user_id,
        a.trade_counter_reset_epoch,
        COALESCE(e.enabled, 0) AS app_access_enabled,
        ets.enabled AS event_trading_enabled,
        ets.event_types AS event_trading_types,
        ets.symbol AS event_trading_symbol,
        ets.entry_seconds_before AS event_trading_entry_seconds_before,
        ets.full_margin AS event_trading_full_margin,
        ets.lot_size AS event_trading_lot_size,
        ets.position_count AS event_trading_position_count,
        ets.profit_target AS event_trading_profit_target,
        ets.breakeven_trigger AS event_trading_breakeven_trigger,
        ets.breakeven_buffer AS event_trading_breakeven_buffer,
        s.*
      FROM trading_accounts a
      LEFT JOIN app_access_entitlements e ON e.user_id = a.user_id
      LEFT JOIN robot_settings s ON s.user_id = a.user_id
      LEFT JOIN event_trading_settings ets ON ets.user_id = a.user_id
      WHERE a.connection_key = ?
      LIMIT 1
    `)
    .bind(key)
    .first();

  if (!account) return json({ ok: false, error: "unknown_key" }, 401);

  const now = new Date().toISOString();
  const normalizedOpenTrades = normalizeTrades(body.open_trades);
  const normalizedPendingOrders = normalizePending(body.pending_orders);
  const openTrades = JSON.stringify(normalizedOpenTrades);
  const pendingOrders = JSON.stringify(normalizedPendingOrders);

  const update = await db.prepare(`
    UPDATE trading_accounts
    SET balance = ?, equity = ?, account_currency = COALESCE(?, account_currency),
        status = 'connected', last_heartbeat = ?, updated_at = ?,
        login = CASE WHEN ? IS NOT NULL AND ? <> '' THEN substr(?, 1, 32) ELSE login END,
        broker_server = CASE WHEN ? IS NOT NULL AND ? <> '' THEN substr(?, 1, 100) ELSE broker_server END,
        ea_version = CASE WHEN ? IS NOT NULL AND ? <> '' THEN substr(?, 1, 20) ELSE ea_version END,
        open_trades = ?, pending_orders = ?, open_trade_count = ?, pending_order_count = ?,
        trade_entries_today = COALESCE(?, trade_entries_today),
        trade_counter_reset_ack_epoch = CASE WHEN ? IS NOT NULL AND ? = trade_counter_reset_epoch THEN ? ELSE trade_counter_reset_ack_epoch END
    WHERE id = ? AND user_id = ?
  `).bind(
    balance, equity, accountCurrency, now, now,
    typeof body.login === "string" ? body.login : null,
    typeof body.login === "string" ? body.login : null,
    typeof body.login === "string" ? body.login : null,
    typeof body.server === "string" ? body.server : null,
    typeof body.server === "string" ? body.server : null,
    typeof body.server === "string" ? body.server : null,
    typeof body.ea_version === "string" ? body.ea_version : null,
    typeof body.ea_version === "string" ? body.ea_version : null,
    typeof body.ea_version === "string" ? body.ea_version : null,
    openTrades, pendingOrders, normalizedOpenTrades.length, normalizedPendingOrders.length,
    Number.isInteger(body.trade_entries_today) && body.trade_entries_today >= 0 ? body.trade_entries_today : null,
    Number.isInteger(body.trade_counter_reset_ack_epoch) ? body.trade_counter_reset_ack_epoch : null,
    Number.isInteger(body.trade_counter_reset_ack_epoch) ? body.trade_counter_reset_ack_epoch : null,
    Number.isInteger(body.trade_counter_reset_ack_epoch) ? body.trade_counter_reset_ack_epoch : null,
    account.account_id, account.account_user_id
  ).run();

  if (update.meta?.changes !== 1) return json({ ok: false, error: "status_update_failed" }, 500);

  const ack = body.last_command_result;
  if (ack && typeof ack.id === "string" && ["confirmed", "failed"].includes(ack.status)) {
    const patch = ack.status === "confirmed"
      ? "UPDATE robot_commands SET status = 'confirmed', confirmed_at = ? WHERE id = ? AND user_id = ? AND status IN ('pending','delivered') RETURNING command"
      : "UPDATE robot_commands SET status = 'failed' WHERE id = ? AND user_id = ? AND status IN ('pending','delivered') RETURNING command";
    const result = ack.status === "confirmed"
      ? await db.prepare(patch).bind(now, ack.id, account.account_user_id).all()
      : await db.prepare(patch).bind(ack.id, account.account_user_id).all();
    if (!result.success) return json({ ok: false, error: "acknowledgement_failed" }, 500);
    const changed = result.results?.[0];
    if (changed?.command) {
      await logCommandStatus(db, account.account_user_id, ack.id, changed.command, ack.status, now);
    }
  }

  const expiry = new Date(Date.now() - 60_000).toISOString();
  const cleanup = await db.prepare(
    "UPDATE robot_commands SET status = 'failed' WHERE user_id = ? AND status IN ('pending','delivered') AND created_at < ? RETURNING id, command"
  ).bind(account.account_user_id, expiry).all();
  if (!cleanup.success) return json({ ok: false, error: "command_cleanup_failed" }, 500);
  for (const expired of cleanup.results || []) {
    await logCommandStatus(db, account.account_user_id, expired.id, expired.command, "failed", now);
  }

  // Access entitlement was loaded with the account in the initial joined query.
  const accessEnabled = Number(account.app_access_enabled) === 1;
  const eventTrading = await buildEventTradingPayload(db, account, accessEnabled, now);

  // Never deliver START or other trading commands while App Access is absent/revoked.
  // Always allow STOP so an EA can halt promptly after access is removed.
  // Claim the next command exactly once. A command must be marked delivered
  // before it is returned, otherwise every five-second poll can redeliver it.
  // STOP remains deliverable after App Access is revoked so the EA can halt promptly.
  const command = await db.prepare(`
    UPDATE robot_commands
    SET status = 'delivered', delivered_at = ?
    WHERE id = (
      SELECT id FROM robot_commands
      WHERE user_id = ? AND status = 'pending'
        AND (? = 1 OR command = 'STOP')
      ORDER BY created_at ASC
      LIMIT 1
    )
    AND status = 'pending'
    RETURNING id, command
  `).bind(now, account.account_user_id, accessEnabled ? 1 : 0).first();

  // Robot settings were loaded with the account in the initial joined query.
  const s = settingsPayload(account);
  // Never let a stale is_running=1 setting bypass a revoked/missing entitlement.
  if (!accessEnabled) s.is_running = false;

  return json({
    ok: true,
    server_time_epoch: Math.floor(Date.now() / 1000),
    maintenance_mode: s.maintenance_mode,
    access_enabled: accessEnabled,
    running: s.is_running && !s.maintenance_mode,
    strategy: s.strategy,
    timeframe: s.timeframe,
    higher_timeframe: s.higher_timeframe,
    scalper_frequency: s.scalper_frequency,
    trade_direction: s.trade_direction,
    bias_ma_type: s.bias_ma_type,
    scalper_strict_bias: s.scalper_strict_bias,
    lot_size: s.lot_size,
    risk_percent: s.risk_percent,
    max_trades: s.max_trades,
    max_daily_entries_account: s.max_daily_entries_account,
    stop_loss_range_percent: s.stop_loss_range_percent,
    coordinator_poll_seconds: s.coordinator_poll_seconds,
    pairs: s.pairs,
    alerts_enabled: s.alerts_enabled,
    break_even_enabled: s.break_even_enabled,
    breakeven_enabled: s.breakeven_enabled,
    break_even_trigger: s.break_even_trigger,
    breakeven_trigger_points: s.breakeven_trigger_points,
    breakeven_lock_in_points: s.breakeven_lock_in_points,
    breakeven_buffer: s.breakeven_buffer,
    breakeven_profit_target: s.breakeven_profit_target,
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
    settings: s,
    event_trading: eventTrading,
    event_trading_enabled: eventTrading.enabled,
    event_trading_symbol: eventTrading.symbol,
    event_trading_entry_seconds_before: eventTrading.entry_seconds_before,
    event_trading_full_margin: eventTrading.full_margin,
    event_trading_lot_size: eventTrading.lot_size,
    event_trading_position_count: eventTrading.position_count,
    event_trading_profit_target: eventTrading.profit_target,
    event_trading_breakeven_trigger: eventTrading.breakeven_trigger,
    event_trading_breakeven_buffer: eventTrading.breakeven_buffer,
    event_trading_event_id: eventTrading.event_id,
    event_trading_event_ts: eventTrading.event_ts,
    event_trading_event_title: eventTrading.event_title,
    event_trading_direction: eventTrading.direction,
    pending_command_id: command?.id ?? "",
    pending_command_type: command?.command ?? "",
    trade_counter_reset_epoch: Number(account.trade_counter_reset_epoch) || 0,
    trade_entries_today: Number.isInteger(body.trade_entries_today) ? body.trade_entries_today : 0,
  });
}


function base64url(bytes) {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "");
}
function randomToken(bytes = 32) {
  const data = new Uint8Array(bytes);
  crypto.getRandomValues(data);
  return base64url(data);
}
function fromBase64url(value) {
  const padded = value.replaceAll("-", "+").replaceAll("_", "/") + "=".repeat((4 - value.length % 4) % 4);
  return Uint8Array.from(atob(padded), c => c.charCodeAt(0));
}
async function passwordHash(password, salt = randomToken(16)) {
  const material = await crypto.subtle.importKey("raw", new TextEncoder().encode(password), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: fromBase64url(salt), iterations: 100000 }, material, 256);
  return { salt, hash: base64url(new Uint8Array(bits)) };
}
async function verifyPassword(password, encoded) {
  if (typeof encoded !== "string") return false;
  const parts = encoded.split("$");
  if (parts.length !== 3 || parts[0] !== "pbkdf2-sha256") return false;
  const result = await passwordHash(password, parts[1]);
  return constantTimeEqual(result.hash, parts[2]);
}
function constantTimeEqual(a, b) {
  if (typeof a !== "string" || typeof b !== "string" || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}
async function createPasswordRecord(password) {
  const result = await passwordHash(password);
  return "pbkdf2-sha256$" + result.salt + "$" + result.hash;
}
async function readBody(request) {
  try { const body = await request.json(); return body && typeof body === "object" && !Array.isArray(body) ? body : null; }
  catch { return null; }
}
async function hashSessionToken(token) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token));
  return base64url(new Uint8Array(digest));
}
async function requireUser(request, env) {
  const header = request.headers.get("Authorization") || "";
  const token = header.startsWith("Bearer ") ? header.slice(7).trim() : "";
  if (token.length < 30 || token.length > 200) return null;
  const tokenHash = await hashSessionToken(token);
  const row = await env.DB.prepare("SELECT u.id,u.name,u.email,u.emailVerified FROM session s JOIN user u ON u.id=s.userId WHERE s.token=? AND s.expiresAt>? LIMIT 1").bind(tokenHash, Date.now()).first();
  return row ? { id:row.id,name:row.name,email:row.email,emailVerified:row.emailVerified,tokenHash } : null;
}
async function createSession(env, userId, request) {
  const now = Date.now();
  const token = randomToken(32);
  const tokenHash = await hashSessionToken(token);
  await env.DB.prepare("INSERT INTO session (id,expiresAt,token,createdAt,updatedAt,ipAddress,userAgent,userId) VALUES (?,?,?,?,?,?,?,?)")
    .bind(crypto.randomUUID(),now+30*24*60*60*1000,tokenHash,now,now,request.headers.get("CF-Connecting-IP")||null,(request.headers.get("User-Agent")||"").slice(0,300),userId).run();
  return token;
}
async function ensureUserRows(env, userId) {
  const key = randomToken(15).toUpperCase();
  await env.DB.batch([
    env.DB.prepare("INSERT OR IGNORE INTO trading_accounts (id,user_id,connection_key) VALUES (?,?,?)").bind(crypto.randomUUID(),userId,key),
    env.DB.prepare("INSERT OR IGNORE INTO robot_settings (user_id) VALUES (?)").bind(userId),
    env.DB.prepare("INSERT OR IGNORE INTO app_access_entitlements (user_id,enabled) VALUES (?,0)").bind(userId)
  ]);
}

async function enforceAuthRateLimit(request, env, action) {
  const ip = request.headers.get("CF-Connecting-IP") || "unknown";
  const bucket = action + ":" + ip.slice(0,80);
  const now = Date.now();
  const windowMs = 15 * 60 * 1000;
  const current = await env.DB.prepare("SELECT window_started_at,attempts,blocked_until FROM auth_rate_limits WHERE bucket=? LIMIT 1").bind(bucket).first();
  if (Number(current?.blocked_until) > now) return false;
  if (!current || now - Number(current.window_started_at) >= windowMs) {
    await env.DB.prepare("INSERT INTO auth_rate_limits (bucket,window_started_at,attempts,blocked_until) VALUES (?,?,1,0) ON CONFLICT(bucket) DO UPDATE SET window_started_at=excluded.window_started_at,attempts=1,blocked_until=0").bind(bucket,now).run();
    return true;
  }
  const attempts = Number(current.attempts) + 1;
  const blockedUntil = attempts > 8 ? now + windowMs : 0;
  await env.DB.prepare("UPDATE auth_rate_limits SET attempts=?,blocked_until=? WHERE bucket=?").bind(attempts,blockedUntil,bucket).run();
  return attempts <= 8;
}


function smtpBase64(value) {
  return btoa(unescape(encodeURIComponent(value)));
}

async function sendPasswordResetEmail(env, recipient, resetUrl) {
  if (!env.GMAIL_USER || !env.MAIL_APP_PASSWORD) throw new Error("mail_not_configured");
  const socket = connect({ hostname: "smtp.gmail.com", port: 465 }, { secureTransport: "on" });
  const reader = socket.readable.getReader();
  const writer = socket.writable.getWriter();
  const decoder = new TextDecoder();
  const encoder = new TextEncoder();
  let buffer = "";

  async function readLine() {
    while (!buffer.includes("\r\n")) {
      const chunk = await reader.read();
      if (chunk.done) throw new Error("smtp_connection_closed");
      buffer += decoder.decode(chunk.value, { stream: true });
      if (buffer.length > 16000) throw new Error("smtp_response_too_large");
    }
    const index = buffer.indexOf("\r\n");
    const line = buffer.slice(0, index);
    buffer = buffer.slice(index + 2);
    return line;
  }
  async function response(expected) {
    let line = await readLine();
    const code = line.slice(0, 3);
    while (line.length > 3 && line[3] === "-") line = await readLine();
    if (!expected.includes(code)) throw new Error("smtp_rejected_" + code);
    return line;
  }
  async function command(value, expected) {
    await writer.write(encoder.encode(value + "\r\n"));
    return response(expected);
  }

  try {
    await response(["220"]);
    await command("EHLO mopsentry-website.pages.dev", ["250"]);
    await command("AUTH LOGIN", ["334"]);
    await command(smtpBase64(env.GMAIL_USER), ["334"]);
    await command(smtpBase64(env.MAIL_APP_PASSWORD.replace(/\s+/g, "")), ["235"]);
    await command("MAIL FROM:<" + env.GMAIL_USER + ">", ["250"]);
    await command("RCPT TO:<" + recipient + ">", ["250", "251"]);
    await command("DATA", ["354"]);
    const subject = "=?UTF-8?B?" + smtpBase64("Reset your MOPSENTRY password") + "?=";
    const body = [
      "Hello,",
      "",
      "We received a request to create a new password for your MOPSENTRY account.",
      "Use the secure link below within 30 minutes:",
      "",
      resetUrl,
      "",
      "If you did not request this, you can ignore this email. Your password will not change.",
      "",
      "MOPSENTRY Support",
    ].join("\r\n");
    const message = [
      "From: MOPSENTRY <" + env.GMAIL_USER + ">",
      "To: <" + recipient + ">",
      "Subject: " + subject,
      "MIME-Version: 1.0",
      "Content-Type: text/plain; charset=UTF-8",
      "Content-Transfer-Encoding: 8bit",
      "",
      body.replace(/(^|\r\n)\./g, "$1.."),
      ".",
    ].join("\r\n");
    await writer.write(encoder.encode(message + "\r\n"));
    await response(["250"]);
    await command("QUIT", ["221"]);
  } finally {
    try { await writer.close(); } catch {}
    try { await reader.cancel(); } catch {}
    try { await socket.close(); } catch {}
  }
}

async function handleApi(request, env, url) {
  const path = url.pathname;
  if (request.method === "POST" && path === "/api/auth/register") {
    if (!(await enforceAuthRateLimit(request,env,"register"))) return json({error:"rate_limited",message:"Too many attempts. Try again in 15 minutes."},429);
    const body = await readBody(request);
    const email = typeof body?.email === "string" ? body.email.trim().toLowerCase() : "";
    const name = typeof body?.name === "string" ? body.name.trim().slice(0,80) : email.split("@")[0];
    const password = body?.password;
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length>254 || typeof password!=="string" || password.length<8 || password.length>128 || !name) return json({error:"invalid_registration",message:"Enter a valid email and a password of at least 8 characters."},400);
    const existing = await env.DB.prepare("SELECT id FROM user WHERE email=? LIMIT 1").bind(email).first();
    if (existing) return json({error:"account_exists",message:"An account with this email already exists."},409);
    const userId=crypto.randomUUID(), now=Date.now();
    let registrationPhase="password_hash";
    try {
      const record=await createPasswordRecord(password);
      registrationPhase="user_and_credentials_insert";
      await env.DB.batch([
        env.DB.prepare("INSERT INTO user (id,name,email,emailVerified,createdAt,updatedAt) VALUES (?,?,?,0,?,?)").bind(userId,name,email,now,now),
        env.DB.prepare("INSERT INTO account (id,accountId,providerId,userId,password,createdAt,updatedAt) VALUES (?,?,?,?,?,?,?)").bind(crypto.randomUUID(),userId,"credential",userId,record,now,now)
      ]);
      registrationPhase="default_account_rows";
      await ensureUserRows(env,userId);
      const approvedAppAccessEmails = new Set(["kgalalelowesi10@gmail.com"]);
      const accessEnabled = approvedAppAccessEmails.has(email);
      if (accessEnabled) {
        const grantedAt = new Date().toISOString();
        await env.DB.prepare("UPDATE app_access_entitlements SET enabled=1,granted_at=?,updated_at=? WHERE user_id=?")
          .bind(grantedAt,grantedAt,userId).run();
      }
      registrationPhase="session_create";
      const token=await createSession(env,userId,request);
      return json({ok:true,token,user:{id:userId,name,email,emailVerified:false},access_enabled:accessEnabled},201);
    } catch(error) {
      console.error("MOPSENTRY registration failed", { phase:registrationPhase, name:error?.name, message:error?.message, stack:error?.stack });
      const diagnosticName = typeof error?.name === "string" ? error.name.slice(0,60) : "Error";
      const diagnosticMessage = typeof error?.message === "string" ? error.message.replace(/[\\r\\n\\t]/g," ").slice(0,180) : "Unknown password hashing error";
      return json({error:"registration_failed",phase:registrationPhase,message:"Account creation failed during "+registrationPhase.replaceAll("_"," ")+": "+diagnosticName+": "+diagnosticMessage},500);
    }
  }
  if (request.method === "POST" && path === "/api/auth/request-password-reset") {
    if (!(await enforceAuthRateLimit(request, env, "password_reset_request"))) {
      return json({ error: "rate_limited", message: "Too many attempts. Try again in 15 minutes." }, 429);
    }
    const body = await readBody(request);
    const email = typeof body?.email === "string" ? body.email.trim().toLowerCase() : "";
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) {
      return json({ error: "invalid_email", message: "Enter a valid email address." }, 400);
    }

    const generic = { ok: true, message: "If an account exists for that email, a password reset link will be sent shortly." };
    const user = await env.DB.prepare("SELECT id FROM user WHERE email = ? LIMIT 1").bind(email).first();
    if (!user) return json(generic);

    const token = randomToken(32);
    const tokenHash = await hashSessionToken(token);
    const identifier = "mopsentry-password-reset:" + email;
    const now = Date.now();
    const expiresAt = now + 30 * 60 * 1000;
    await env.DB.batch([
      env.DB.prepare("DELETE FROM verification WHERE identifier = ?").bind(identifier),
      env.DB.prepare("INSERT INTO verification (id, identifier, value, expiresAt, createdAt, updatedAt) VALUES (?, ?, ?, ?, ?, ?)")
        .bind(crypto.randomUUID(), identifier, tokenHash, expiresAt, now, now),
    ]);

    const resetUrl = "https://mopsentry-website.pages.dev/auth?token=" +
      encodeURIComponent(token) + "&email=" + encodeURIComponent(email);
    try {
      await sendPasswordResetEmail(env, email, resetUrl);
    } catch (error) {
      await env.DB.prepare("DELETE FROM verification WHERE identifier = ? AND value = ?").bind(identifier, tokenHash).run();
      console.error("MOPSENTRY password reset email failed", {
        name: error?.name || "Error",
        message: String(error?.message || "mail_delivery_failed").slice(0, 120),
      });
      return json(generic);
    }
    return json(generic);
  }
  if (request.method === "POST" && path === "/api/auth/reset-password") {
    if (!(await enforceAuthRateLimit(request,env,"password_reset"))) return json({error:"rate_limited",message:"Too many attempts. Try again in 15 minutes."},429);
    const body=await readBody(request);
    const email=typeof body?.email==="string"?body.email.trim().toLowerCase():"";
    const token=typeof body?.token==="string"?body.token:"";
    const password=typeof body?.password==="string"?body.password:"";
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || token.length<20 || token.length>200 || password.length<8 || password.length>128) return json({error:"invalid_reset",message:"The reset link is invalid or expired. Request a new reset link."},400);
    const identifier="mopsentry-password-reset:"+email;
    const tokenHash=await hashSessionToken(token);
    const verification=await env.DB.prepare("SELECT id FROM verification WHERE identifier=? AND value=? AND expiresAt>? ORDER BY createdAt DESC LIMIT 1").bind(identifier,tokenHash,Date.now()).first();
    if (!verification) return json({error:"invalid_reset",message:"The reset link is invalid or expired. Request a new reset link."},400);
    const user=await env.DB.prepare("SELECT id FROM user WHERE email=? LIMIT 1").bind(email).first();
    if (!user) return json({error:"invalid_reset",message:"The reset link is invalid or expired. Request a new reset link."},400);
    const passwordRecord=await createPasswordRecord(password), now=Date.now();
    const changed=await env.DB.prepare("UPDATE account SET password=?,updatedAt=? WHERE userId=? AND providerId='credential'").bind(passwordRecord,now,user.id).run();
    if (changed.meta?.changes!==1) return json({error:"reset_unavailable",message:"Password reset could not be completed. Contact MOPSENTRY support."},500);
    await env.DB.batch([
      env.DB.prepare("DELETE FROM verification WHERE id=?").bind(verification.id),
      env.DB.prepare("DELETE FROM session WHERE userId=?").bind(user.id)
    ]);
    return json({ok:true,message:"Password updated. Sign in with your new password."});
  }
  if (request.method === "POST" && path === "/api/auth/login") {
    if (!(await enforceAuthRateLimit(request,env,"login"))) return json({error:"rate_limited",message:"Too many attempts. Try again in 15 minutes."},429);
    const body=await readBody(request), email=typeof body?.email==="string"?body.email.trim().toLowerCase():"", password=typeof body?.password==="string"?body.password:"";
    if (!email || !password || password.length>128) return json({error:"invalid_credentials",message:"Email or password is incorrect."},400);
    const row=await env.DB.prepare("SELECT u.id,u.name,u.email,u.emailVerified,a.password FROM user u JOIN account a ON a.userId=u.id AND a.providerId='credential' WHERE u.email=? LIMIT 1").bind(email).first();
    if (row && !row.password) return json({error:"password_reset_required",message:"Your account has moved to the new MOPSENTRY system. Use the password reset link sent to your email to create a new password."},403);
    if (!row || !(await verifyPassword(password,row.password))) return json({error:"invalid_credentials",message:"Email or password is incorrect."},401);
    await ensureUserRows(env,row.id);
    const token=await createSession(env,row.id,request);
    return json({ok:true,token,user:{id:row.id,name:row.name,email:row.email,emailVerified:!!row.emailVerified}});
  }
  if (request.method === "GET" && path === "/api/auth/me") {
    const user=await requireUser(request,env);
    if (!user) return json({error:"unauthorized"},401);
    return json({user:{id:user.id,name:user.name,email:user.email,emailVerified:!!user.emailVerified}});
  }
  if (request.method === "POST" && path === "/api/auth/logout") {
    const user=await requireUser(request,env);
    if (user) await env.DB.prepare("DELETE FROM session WHERE token=?").bind(user.tokenHash).run();
    return json({ok:true});
  }
  const user=await requireUser(request,env);
  if (!user) return json({error:"unauthorized"},401);
  if (request.method === "POST" && path === "/api/admin/bootstrap") {
    const body = await readBody(request);
    if (!env.MOPSENTRY_OWNER_BOOTSTRAP || typeof body?.code !== "string" || body.code !== env.MOPSENTRY_OWNER_BOOTSTRAP) {
      return json({error:"bootstrap_denied"},403);
    }
    const existingOwner = await env.DB.prepare("SELECT id FROM user WHERE role='owner' LIMIT 1").first();
    if (existingOwner && existingOwner.id !== user.id) return json({error:"owner_already_configured"},409);
    const now = new Date().toISOString();
    await env.DB.batch([
      env.DB.prepare("UPDATE user SET role='owner',vps_entitled=1,updatedAt=? WHERE id=?").bind(Date.now(),user.id),
      env.DB.prepare("INSERT INTO app_access_entitlements (user_id,enabled,granted_at,updated_at) VALUES (?,1,?,?) ON CONFLICT(user_id) DO UPDATE SET enabled=1,granted_at=excluded.granted_at,updated_at=excluded.updated_at").bind(user.id,now,now)
    ]);
    return json({ok:true,role:"owner",vps_entitled:true,access_enabled:true});
  }
  const currentRole = await env.DB.prepare("SELECT role FROM user WHERE id=? LIMIT 1").bind(user.id).first();
  if (request.method === "GET" && path === "/api/signals/access") {
    const access = await env.DB.prepare(
      "SELECT u.role, CASE WHEN p.enabled=1 AND (p.expires_at IS NULL OR p.expires_at > ?) THEN 1 ELSE 0 END AS premium_enabled FROM user u LEFT JOIN premium_entitlements p ON p.user_id=u.id WHERE u.id=? LIMIT 1"
    ).bind(new Date().toISOString(), user.id).first();
    if (!access) return json({ error: "user_not_found" }, 404);
    return json({ detailed_access: access.role === "owner" || Number(access.premium_enabled) === 1, premium_enabled: access.role === "owner" || Number(access.premium_enabled) === 1 });
  }

  if (request.method === "GET" && path === "/api/ea/logs") {
    const rows = await env.DB.prepare(
      "SELECT event_id,severity,code,symbol,strategy,message,created_at FROM ea_diagnostic_logs WHERE user_id=? ORDER BY created_at DESC LIMIT 60"
    ).bind(user.id).all();
    if (!rows.success) return json({ error: "ea_logs_unavailable" }, 500);
    return json({ logs: rows.results || [] });
  }

  if (request.method === "GET" && path === "/api/admin/users") {
    if (currentRole?.role !== "owner") return json({error:"forbidden"},403);
    const rows = await env.DB.prepare("SELECT u.id,u.name,u.email,u.role,u.vps_entitled,COALESCE(a.enabled,0) AS app_access_enabled,CASE WHEN p.enabled=1 AND (p.expires_at IS NULL OR p.expires_at > ?) THEN 1 ELSE 0 END AS premium_enabled,p.expires_at AS premium_expires_at,t.status AS ea_status,t.last_heartbeat,t.ea_version,COALESCE(t.trade_entries_today,0) AS trade_entries_today,COALESCE(t.trade_counter_reset_epoch,0) AS trade_counter_reset_epoch,COALESCE(t.trade_counter_reset_ack_epoch,0) AS trade_counter_reset_ack_epoch,COALESCE(r.max_daily_entries_account,0) AS max_daily_entries_account FROM user u LEFT JOIN app_access_entitlements a ON a.user_id=u.id LEFT JOIN premium_entitlements p ON p.user_id=u.id LEFT JOIN trading_accounts t ON t.user_id=u.id LEFT JOIN robot_settings r ON r.user_id=u.id ORDER BY u.createdAt DESC LIMIT 100").bind(new Date().toISOString()).all();
    if (!rows.success) return json({error:"admin_users_unavailable"},500);
    return json({users:rows.results||[]});
  }
  if (request.method === "PATCH" && path === "/api/admin/premium") {
    if (currentRole?.role !== "owner") return json({error:"forbidden"},403);
    const body = await readBody(request);
    if (typeof body?.user_id !== "string" || typeof body?.enabled !== "boolean") return json({error:"invalid_premium_update"},400);
    const target = await env.DB.prepare("SELECT id,role FROM user WHERE id=? LIMIT 1").bind(body.user_id).first();
    if (!target) return json({error:"user_not_found"},404);
    if (target.role === "owner") return json({error:"owner_premium_is_automatic"},403);
    let expiresAt = null;
    if (body.enabled && body.expires_at !== undefined && body.expires_at !== null && body.expires_at !== "") {
      const parsed = Date.parse(body.expires_at);
      if (!Number.isFinite(parsed) || parsed <= Date.now()) return json({error:"invalid_premium_expiry"},400);
      expiresAt = new Date(parsed).toISOString();
    }
    const now = new Date().toISOString();
    await env.DB.prepare("INSERT INTO premium_entitlements (user_id,enabled,granted_at,expires_at,updated_at,granted_by) VALUES (?,?,?,?,?,?) ON CONFLICT(user_id) DO UPDATE SET enabled=excluded.enabled,granted_at=CASE WHEN excluded.enabled=1 THEN excluded.granted_at ELSE NULL END,expires_at=CASE WHEN excluded.enabled=1 THEN excluded.expires_at ELSE NULL END,updated_at=excluded.updated_at,granted_by=excluded.granted_by")
      .bind(body.user_id,body.enabled?1:0,body.enabled?now:null,expiresAt,now,user.id).run();
    return json({ok:true,user_id:body.user_id,enabled:body.enabled,expires_at:expiresAt});
  }

  if (request.method === "PATCH" && path === "/api/admin/access") {
    if (currentRole?.role !== "owner") return json({error:"forbidden"},403);
    const body = await readBody(request);
    if (typeof body?.user_id !== "string" || typeof body?.enabled !== "boolean") return json({error:"invalid_access_update"},400);
    const target = await env.DB.prepare("SELECT id FROM user WHERE id=? LIMIT 1").bind(body.user_id).first();
    if (!target) return json({error:"user_not_found"},404);
    const now = new Date().toISOString();
    await env.DB.prepare("INSERT INTO app_access_entitlements (user_id,enabled,granted_at,updated_at) VALUES (?,?,?,?) ON CONFLICT(user_id) DO UPDATE SET enabled=excluded.enabled,granted_at=CASE WHEN excluded.enabled=1 THEN excluded.granted_at ELSE NULL END,updated_at=excluded.updated_at")
      .bind(body.user_id,body.enabled?1:0,body.enabled?now:null,now).run();
    return json({ok:true,user_id:body.user_id,enabled:body.enabled});
  }

  const resetTradeCounterMatch = path.match(/^\/api\/admin\/users\/([A-Za-z0-9-]{1,80})\/reset-trade-counter$/);
  if (request.method === "POST" && resetTradeCounterMatch) {
    if (currentRole?.role !== "owner") return json({ error: "forbidden" }, 403);
    const targetId = resetTradeCounterMatch[1];
    const target = await env.DB.prepare("SELECT id,role FROM user WHERE id=? LIMIT 1").bind(targetId).first();
    if (!target) return json({ error: "user_not_found" }, 404);
    if (target.role === "owner") return json({ error: "owner_settings_locked" }, 403);
    const account = await env.DB.prepare("SELECT id,trade_counter_reset_epoch FROM trading_accounts WHERE user_id=? LIMIT 1").bind(targetId).first();
    if (!account) return json({ error: "trading_account_not_found" }, 404);
    const resetEpoch = Math.max(Math.floor(Date.now() / 1000), (Number(account.trade_counter_reset_epoch) || 0) + 1);
    const now = new Date().toISOString();
    const update = await env.DB.prepare(
      "UPDATE trading_accounts SET trade_entries_today=0,trade_counter_reset_epoch=?,updated_at=? WHERE user_id=?"
    ).bind(resetEpoch, now, targetId).run();
    if (update.meta?.changes !== 1) return json({ error: "trade_counter_reset_failed" }, 500);
    return json({ ok: true, reset_requested: true, reset_epoch: resetEpoch, message: "Reset requested. The EA will apply it on its next check-in." });
  }

  const diagnosticsMatch = path.match(/^\/api\/admin\/users\/([A-Za-z0-9-]{1,80})\/diagnostics$/);
  if (request.method === "GET" && diagnosticsMatch) {
    if (currentRole?.role !== "owner") return json({ error: "forbidden" }, 403);
    const targetId = diagnosticsMatch[1];
    const target = await env.DB.prepare("SELECT id FROM user WHERE id=? LIMIT 1").bind(targetId).first();
    if (!target) return json({ error: "user_not_found" }, 404);
    const rows = await env.DB.prepare(
      "SELECT event_id,severity,code,symbol,strategy,message,created_at FROM ea_diagnostic_logs WHERE user_id=? ORDER BY created_at DESC LIMIT 60"
    ).bind(targetId).all();
    if (!rows.success) return json({ error: "diagnostics_unavailable" }, 500);
    return json({ logs: rows.results || [] });
  }

  const adminSettingsPrefix = "/api/admin/users/";
  const adminSettingsSuffix = "/settings";
  const adminStudentId = path.startsWith(adminSettingsPrefix) && path.endsWith(adminSettingsSuffix)
    ? path.slice(adminSettingsPrefix.length, -adminSettingsSuffix.length)
    : "";
  const adminStudentSettings = adminStudentId && /^[A-Za-z0-9-]{1,80}$/.test(adminStudentId) ? [null, adminStudentId] : null;
  if (adminStudentSettings && (request.method === "GET" || request.method === "PATCH")) {
    if (currentRole?.role !== "owner") return json({ error: "forbidden" }, 403);
    const targetId = adminStudentSettings[1];
    const target = await env.DB.prepare("SELECT id,role FROM user WHERE id=? LIMIT 1").bind(targetId).first();
    if (!target) return json({ error: "user_not_found" }, 404);
    if (target.role === "owner") return json({ error: "owner_settings_locked" }, 403);
    await env.DB.prepare("INSERT OR IGNORE INTO robot_settings (user_id) VALUES (?)").bind(targetId).run();
    if (request.method === "GET") {
      const row = await env.DB.prepare("SELECT * FROM robot_settings WHERE user_id=? LIMIT 1").bind(targetId).first();
      return json({ settings: settingsPayload(row) });
    }
    const body = await readBody(request);
    const patch = body?.settings && typeof body.settings === "object" ? body.settings : body;
    const result = await persistRobotSettings(env.DB, targetId, patch, false, true);
    if (result.error) return json({ error: result.error }, result.status);
    return json({ ok: true, settings: result.settings });
  }
  if (request.method === "GET" && path === "/api/account") {
    const [account,access]=await Promise.all([
      env.DB.prepare("SELECT platform,broker_server,login,connection_key,status,last_heartbeat,balance,equity,account_currency,ea_state,ea_version,open_trade_count,pending_order_count,open_trades,pending_orders FROM trading_accounts WHERE user_id=? LIMIT 1").bind(user.id).first(),
      env.DB.prepare("SELECT enabled FROM app_access_entitlements WHERE user_id=? LIMIT 1").bind(user.id).first()
    ]);
    return json({user:{id:user.id,name:user.name,email:user.email},account,access_enabled:Number(access?.enabled)===1});
  }
  if (request.method === "PATCH" && path === "/api/account") {
    const body=await readBody(request);
    const platform=body?.platform==="mt4"?"mt4":body?.platform==="mt5"?"mt5":null;
    const server=typeof body?.broker_server==="string"?body.broker_server.trim().slice(0,100):null;
    const login=typeof body?.login==="string"?body.login.trim().slice(0,32):null;
    if (!platform || server===null || login===null) return json({error:"invalid_account_details"},400);
    await env.DB.prepare("UPDATE trading_accounts SET platform=?,broker_server=?,login=?,updated_at=? WHERE user_id=?").bind(platform,server,login,new Date().toISOString(),user.id).run();
    return json({ok:true});
  }
  if (request.method === "POST" && path === "/api/account/rotate-key") {
    const key=randomToken(15).toUpperCase();
    await env.DB.prepare("UPDATE trading_accounts SET connection_key=?,status='pending',last_heartbeat=NULL,updated_at=? WHERE user_id=?").bind(key,new Date().toISOString(),user.id).run();
    return json({ok:true,connection_key:key});
  }
  if (request.method === "GET" && path === "/api/direct-accounts") {
    const rows = await env.DB.prepare(
      "SELECT id,broker_server,account_login,account_name,broker_name,account_currency,connection_status,access_mode,last_sync_at,created_at FROM mt5_direct_connections WHERE user_id=? ORDER BY created_at DESC LIMIT 20"
    ).bind(user.id).all();
    if (!rows.success) return json({error:"direct_accounts_unavailable"},500);
    return json({accounts:rows.results||[]});
  }
  if (request.method === "POST" && path === "/api/direct-accounts") {
    const body = await readBody(request);
    const server = typeof body?.broker_server === "string" ? body.broker_server.trim().slice(0,100) : "";
    const login = typeof body?.account_login === "string" ? body.account_login.trim() : "";
    if (!server || /[\\r\\n\\0]/.test(server) || !/^\\d{3,20}$/.test(login)) {
      return json({error:"invalid_direct_account",message:"Enter a valid MT5 broker server and numeric account login."},400);
    }
    const id = crypto.randomUUID();
    try {
      await env.DB.prepare(
        "INSERT INTO mt5_direct_connections (id,user_id,platform,broker_server,account_login,connection_status,access_mode) VALUES (?,?,'MT5',?,?,'pending','investor')"
      ).bind(id,user.id,server,login).run();
    } catch {
      return json({error:"direct_account_exists",message:"This MT5 account is already saved."},409);
    }
    return json({ok:true,id,connection_status:"pending",access_mode:"investor"},201);
  }
  const directAccountDelete = path.match(/^\/api\/direct-accounts\/([A-Za-z0-9-]{1,80})$/);
  if (request.method === "DELETE" && directAccountDelete) {
    const result = await env.DB.prepare("DELETE FROM mt5_direct_connections WHERE id=? AND user_id=?")
      .bind(directAccountDelete[1],user.id).run();
    if (result.meta?.changes !== 1) return json({error:"direct_account_not_found"},404);
    return json({ok:true});
  }
  if (request.method === "GET" && path === "/api/settings") {
    const row=await env.DB.prepare("SELECT * FROM robot_settings WHERE user_id=? LIMIT 1").bind(user.id).first();
    return json({settings:settingsPayload(row)});
  }
  if (request.method === "PATCH" && path === "/api/settings") {
    const body = await readBody(request);
    const patch = body?.settings && typeof body.settings === "object" ? body.settings : body;
    if (patch?.is_running === true) {
      const access = await env.DB.prepare("SELECT enabled FROM app_access_entitlements WHERE user_id=? LIMIT 1").bind(user.id).first();
      if (Number(access?.enabled) !== 1) return json({ error: "access_required", message: "App Access must be enabled before MOPSENTRY can be started." }, 403);
    }
    const result = await persistRobotSettings(env.DB, user.id, patch, true);
    if (result.error) return json({ error: result.error }, result.status);
    return json({ ok: true, settings: result.settings });
  }

  if (request.method === "GET" && path === "/api/event-trading") {
    const row = await env.DB.prepare("SELECT enabled,event_types,symbol,entry_seconds_before,full_margin,lot_size,position_count,profit_target,breakeven_trigger,breakeven_buffer,updated_at FROM event_trading_settings WHERE user_id=? LIMIT 1").bind(user.id).first();
    const ea = await env.DB.prepare("SELECT ea_version,last_heartbeat FROM trading_accounts WHERE user_id=? ORDER BY last_heartbeat DESC LIMIT 1").bind(user.id).first();
    const heartbeatAge = ea?.last_heartbeat ? Date.now() - Date.parse(ea.last_heartbeat) : Infinity;
    const eaConnected = Number.isFinite(heartbeatAge) && heartbeatAge >= 0 && heartbeatAge < 30000;
    let eventTypes = [];
    try { eventTypes = JSON.parse(row?.event_types || "[]"); } catch {}
    return json({ settings: {
      enabled: Number(row?.enabled) === 1,
      event_types: Array.isArray(eventTypes) ? eventTypes : [],
      symbol: row?.symbol || "XAUUSD",
      entry_seconds_before: Number(row?.entry_seconds_before) || 20,
      full_margin: Number(row?.full_margin) === 1,
      lot_size: Number(row?.full_margin) === 1 ? 0.01 : Number(row?.lot_size) || 0.01,
      position_count: Number(row?.position_count) || 1,
      profit_target: Number(row?.profit_target) || 0,
      breakeven_trigger: Number(row?.breakeven_trigger) || 0,
      breakeven_buffer: Number(row?.breakeven_buffer) || 0,
      updated_at: row?.updated_at || null,
      ea_version: ea?.ea_version || null,
      ea_connected: eaConnected,
    }});
  }
  if (request.method === "PUT" && path === "/api/event-trading") {
    const body = await readBody(request);
    const allowedTypes = ["CPI","NFP","ADP","UNEMPLOYMENT","FOMC","FED_SPEECH","GDP","PCE","RETAIL_SALES","JOBLESS_CLAIMS","PMI"];
    const eventTypes = Array.isArray(body?.event_types) ? [...new Set(body.event_types.filter(x => allowedTypes.includes(x)))] : [];
    const symbol = typeof body?.symbol === "string" ? body.symbol.toUpperCase() : "";
    const seconds = Number(body?.entry_seconds_before);
    const fullMargin = body?.full_margin === true;
    const lot = Number(body?.lot_size);
    const count = Number(body?.position_count);
    const target = Number(body?.profit_target);
    const beTrigger = Number(body?.breakeven_trigger);
    const beBuffer = Number(body?.breakeven_buffer);
    if (!eventTypes.length || eventTypes.length !== body.event_types.length ||
        !["XAUUSD","NAS100","US30","BTCUSD"].includes(symbol) ||
        !Number.isInteger(seconds) || seconds < 1 || seconds > 300 ||
        (!fullMargin && (!Number.isFinite(lot) || lot < 0.01 || lot > 100 || !Number.isInteger(count) || count < 1 || count > 10)) ||
        !Number.isFinite(target) || target <= 0 || !Number.isFinite(beTrigger) || beTrigger <= 0 ||
        !Number.isFinite(beBuffer) || beBuffer < 0 || (body?.enabled !== true && body?.enabled !== false)) {
      return json({ error: "invalid_event_trading_settings", message: "Check the selected events, instrument, entry timing, lot sizing and profit protection values." }, 400);
    }
    const access = await env.DB.prepare("SELECT enabled FROM app_access_entitlements WHERE user_id=? LIMIT 1").bind(user.id).first();
    if (body.enabled && Number(access?.enabled) !== 1) return json({ error: "access_required", message: "App Access must be enabled before Event Trading can be activated." }, 403);
    if (body.enabled) {
      const ea = await env.DB.prepare("SELECT ea_version,last_heartbeat FROM trading_accounts WHERE user_id=? LIMIT 1").bind(user.id).first();
      const heartbeatAge = ea?.last_heartbeat ? Date.now() - Date.parse(ea.last_heartbeat) : Infinity;
      if (Number(ea?.ea_version) < 1.96 || !Number.isFinite(heartbeatAge) || heartbeatAge < 0 || heartbeatAge >= 30000) {
        return json({ error: "event_ea_update_required", message: "Install and connect MOPSENTRY EA v1.96 or later before activating Event Trading. You can save this configuration as inactive in the meantime." }, 409);
      }
    }
    const now = new Date().toISOString();
    await env.DB.prepare(`
      INSERT INTO event_trading_settings (user_id,enabled,event_types,symbol,entry_seconds_before,full_margin,lot_size,position_count,profit_target,breakeven_trigger,breakeven_buffer,updated_at)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?)
      ON CONFLICT(user_id) DO UPDATE SET
        enabled=excluded.enabled,event_types=excluded.event_types,symbol=excluded.symbol,
        entry_seconds_before=excluded.entry_seconds_before,full_margin=excluded.full_margin,
        lot_size=excluded.lot_size,position_count=excluded.position_count,
        profit_target=excluded.profit_target,breakeven_trigger=excluded.breakeven_trigger,
        breakeven_buffer=excluded.breakeven_buffer,updated_at=excluded.updated_at
    `).bind(user.id,body.enabled ? 1 : 0,JSON.stringify(eventTypes),symbol,seconds,fullMargin ? 1 : 0,fullMargin ? 0.01 : lot,fullMargin ? 1 : count,target,beTrigger,beBuffer,now).run();
    return json({ ok: true, settings: { ...body, lot_size: fullMargin ? 0.01 : lot, position_count: fullMargin ? 1 : count, updated_at: now } });
  }

  if (request.method === "GET" && path === "/api/profile") {
    const row = await env.DB.prepare("SELECT role,vps_entitled FROM user WHERE id=? LIMIT 1").bind(user.id).first();
    return json({ role:row?.role||"user", vps_entitled:Number(row?.vps_entitled)===1 });
  }
  if (request.method === "GET" && path === "/api/vps/status") {
    const active = await env.DB.prepare("SELECT i.id FROM vps_orders o JOIN vps_instances i ON i.order_id=o.id WHERE o.user_id=? AND o.status='active' AND i.status='active' LIMIT 1").bind(user.id).first();
    return json({ active:Boolean(active) });
  }
  if (request.method === "GET" && path === "/api/vps/orders") {
    const row = await env.DB.prepare("SELECT id,order_reference,status,package_name,term_months,amount_minor,currency,created_at,current_period_end,email_status FROM vps_orders WHERE user_id=? ORDER BY created_at DESC LIMIT 1").bind(user.id).first();
    const instance = row ? await env.DB.prepare("SELECT status,region,hostname,mt5_terminal_count FROM vps_instances WHERE order_id=? LIMIT 1").bind(row.id).first() : null;
    return json({ order:row||null, instance:instance||null });
  }
  if (request.method === "POST" && path === "/api/vps/orders") {
    const body = await readBody(request);
    const plans = { starter:{name:"STARTER",monthly:189},pro:{name:"PRO",monthly:239},turbo:{name:"TURBO",monthly:299},boost:{name:"BOOST",monthly:799},super:{name:"SUPER",monthly:1269} };
    const packageCode = typeof body?.packageCode==="string"?body.packageCode.toLowerCase():"";
    const plan = plans[packageCode];
    const term = Number(body?.termMonths);
    const customerName = typeof body?.customerName==="string"?body.customerName.trim().slice(0,100):"";
    const customerPhone = typeof body?.customerPhone==="string"?body.customerPhone.trim().slice(0,30):"";
    const customerNotes = typeof body?.customerNotes==="string"?body.customerNotes.trim().slice(0,500):"";
    if (!plan || ![3,6,12].includes(term) || !customerName || !customerPhone) return json({error:"Choose a package and term, and enter your name and phone number."},400);
    const activeStatuses = ["request_received","under_review","awaiting_payment","payment_verified","pending_payment","paid","provisioning","active","past_due","suspended"];
    const placeholders = activeStatuses.map(()=>"?").join(",");
    const existing = await env.DB.prepare("SELECT id,order_reference,status FROM vps_orders WHERE user_id=? AND status IN ("+placeholders+") LIMIT 1").bind(user.id,...activeStatuses).first();
    if (existing) return json({error:"You already have an open VPS order.",existingOrder:existing},409);
    const id=crypto.randomUUID(), now=new Date().toISOString(), amountMinor=plan.monthly*term*100;
    const reference="MOPS-"+randomToken(5).toUpperCase();
    const insert=await env.DB.prepare("INSERT INTO vps_orders (id,user_id,product_code,amount_minor,currency,billing_interval,status,customer_email,customer_name,customer_phone,package_code,package_name,term_months,monthly_amount_minor,customer_notes,email_status,order_reference,created_at,updated_at) VALUES (?,?,'managed_vps_monthly',?,'ZAR','month','request_received',?,?,?,?,?,?,?,?, 'not_configured',?,?,?)")
      .bind(id,user.id,amountMinor,user.email,customerName,customerPhone,packageCode,plan.name,term,plan.monthly*100,customerNotes||null,reference,now,now).run();
    if (insert.meta?.changes!==1) return json({error:"We could not save your VPS order. Please try again."},500);
    await env.DB.prepare("INSERT INTO vps_order_events (id,order_id,user_id,event_type,from_status,to_status,message,created_at) VALUES (?,?,?,'order_received',NULL,'request_received',?,?)")
      .bind(crypto.randomUUID(),id,user.id,"Your VPS request was received. MOPSENTRY will review availability, confirm the final price and contact you manually.",now).run();
    return json({success:true,order:{id,order_reference:reference,status:"request_received",amount_minor:amountMinor,currency:"ZAR",created_at:now,package_name:plan.name,term_months:term,email_status:"not_configured"},message:"Your VPS order request has been recorded. No payment has been collected. MOPSENTRY will contact you to confirm availability and next steps.",emailStatus:"not_configured"},201);
  }
  if (request.method === "GET" && path === "/api/access") {
    const row=await env.DB.prepare("SELECT enabled,granted_at FROM app_access_entitlements WHERE user_id=? LIMIT 1").bind(user.id).first();
    return json({enabled:Number(row?.enabled)===1,granted_at:row?.granted_at??null});
  }
  if (request.method === "GET" && path === "/api/commands") {
    const commandType = url.searchParams.get("command");
    if (commandType && !["START","STOP","CLOSE_ALL"].includes(commandType)) return json({error:"invalid_command"},400);
    const row = commandType
      ? await env.DB.prepare("SELECT id,command,status,created_at,confirmed_at FROM robot_commands WHERE user_id=? AND command=? ORDER BY created_at DESC LIMIT 1").bind(user.id,commandType).first()
      : await env.DB.prepare("SELECT id,command,status,created_at,confirmed_at FROM robot_commands WHERE user_id=? ORDER BY created_at DESC LIMIT 1").bind(user.id).first();
    return json({command:row||null});
  }
  if (request.method === "POST" && path === "/api/commands") {
    const body=await readBody(request), command=body?.command;
    if (!["START","STOP","CLOSE_ALL"].includes(command)) return json({error:"invalid_command"},400);
    const access=await env.DB.prepare("SELECT enabled FROM app_access_entitlements WHERE user_id=? LIMIT 1").bind(user.id).first();
    if (Number(access?.enabled)!==1 && command!=="STOP") return json({error:"access_required"},403);
    const id=crypto.randomUUID(), now=new Date().toISOString();
    await env.DB.prepare("INSERT INTO robot_commands (id,user_id,command,status,created_at) VALUES (?,?,?,'pending',?)").bind(id,user.id,command,now).run();
    await env.DB.prepare("INSERT INTO mopsentry_activity_log (id,user_id,event_type,status,message,details,created_at) VALUES (?,?,'robot_command','queued',?,?,?)").bind(crypto.randomUUID(),user.id,command+" command queued",JSON.stringify({command_id:id,command}),now).run();
    return json({ok:true,id,command,status:"pending"},202);
  }
  if (request.method === "POST" && path === "/api/activity") {
    const body = await readBody(request);
    const eventType = typeof body?.event_type === "string" ? body.event_type.trim().slice(0,80) : "";
    const status = ["saved","queued","acknowledged","failed","info"].includes(body?.status) ? body.status : "info";
    const message = typeof body?.message === "string" ? body.message.trim().slice(0,500) : "";
    if (!eventType || !message) return json({error:"invalid_activity"},400);
    const details = body?.details && typeof body.details === "object" ? JSON.stringify(body.details).slice(0,4000) : "{}";
    await env.DB.prepare("INSERT INTO mopsentry_activity_log (id,user_id,event_type,status,message,details,created_at) VALUES (?,?,?,?,?,?,?)")
      .bind(crypto.randomUUID(),user.id,eventType,status,message,details,new Date().toISOString()).run();
    return json({ok:true});
  }
  if (request.method === "GET" && path === "/api/activity") {
    const rows=await env.DB.prepare("SELECT id,event_type,status,message,details,created_at FROM mopsentry_activity_log WHERE user_id=? ORDER BY created_at DESC LIMIT 30").bind(user.id).all();
    return json({events:rows.results||[]});
  }
  return json({error:"not_found"},404);
}

export default {
  async scheduled(controller, env, ctx) {
    ctx.waitUntil((async () => {
      try {
        await handleFundamentalHistory(
          new Request("https://mopsentry-api.internal/functions/v1/mopsentry-fundamental-history", { method: "POST" }),
          env
        );
      } catch (error) {
        console.error("MOPSENTRY scheduled calendar refresh failed", error);
      }
    })());
  },
  async fetch(request, env) {
    const url = new URL(request.url);
    if (request.method === "OPTIONS") return new Response("ok", { headers: CORS });
    if (request.method === "GET" && url.pathname === "/health") {
      try {
        const probe = await env.DB.prepare("SELECT 1 AS ok").first();
        if (Number(probe?.ok) !== 1) throw new Error("D1 health probe returned an unexpected result");
        return json({ ok: true, service: "mopsentry-api", database: "connected" });
      } catch (error) {
        console.error("MOPSENTRY health probe failed", error);
        return json({ ok: false, service: "mopsentry-api", database: "unavailable" }, 503);
      }
    }
    if (url.pathname === "/functions/v1/mopsentry-fundamental-history" && request.method === "POST") {
      try {
        return await handleFundamentalHistory(request, env);
      } catch (error) {
        console.error("MOPSENTRY fundamental history failed", error);
        return json({ error: "fundamental_history_unavailable" }, 500);
      }
    }
    if (url.pathname === "/functions/v1/mopsentry-ea-log" && request.method === "POST") {
      try { return await handleEADiagnostic(request, env); }
      catch (error) { console.error("MOPSENTRY EA diagnostic failed", error); return json({ ok: false, error: "diagnostic_server_error" }, 500); }
    }
    if (
      (url.pathname === "/functions/v1/mopsentry-ea-checkin" || url.pathname === "/ea/checkin") &&
      request.method === "POST"
    ) {
      try {
        return await handleCheckin(request, env);
      } catch (error) {
        console.error("MOPSENTRY check-in failed", error);
        return json({ ok: false, error: "server_error" }, 500);
      }
    }
    if (url.pathname.startsWith("/api/")) {
      try { return await handleApi(request, env, url); }
      catch (error) { console.error("MOPSENTRY API request failed", error); return json({ error:"server_error" },500); }
    }
    return json({ ok: false, error: "not_found" }, 404);
  },
};