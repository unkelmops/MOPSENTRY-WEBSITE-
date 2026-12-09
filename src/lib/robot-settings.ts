import { queryOptions } from "@tanstack/react-query";
import { apiRequest } from "./mopsentry-api";
import { higherTimeframeSchema, scalperFrequencySchema, timeframeSchema } from "./robot-options";

export type RobotSettings = {
  is_running: boolean; strategy: "trend" | "scalper" | "grid" | "ny_open";
  timeframe: string; higher_timeframe: string; scalper_frequency: "standard" | "aggressive";
  maintenance_mode: boolean; trade_direction: "auto" | "buy_only" | "sell_only"; bias_ma_type: "ema" | "sma"; scalper_strict_bias: boolean;
  automated_stop_loss: boolean; stop_loss_points: number; max_daily_entries_account: number; coordinator_poll_seconds: number;
  breakeven_trigger_points: number; breakeven_lock_in_points: number;
  lot_size: number; risk_percent: number; max_trades: number; pairs: string[];
  alerts_enabled: boolean; break_even_enabled: boolean; break_even_trigger: number;
  breakeven_enabled: boolean; breakeven_buffer: number; breakeven_profit_target: number;
  ny_open_entry_method: "breakout" | "immediate"; ny_open_entry_offset_minutes: 0 | 1 | 2;
  ny_open_direction_filter: "htf" | "buy_only" | "sell_only"; ny_open_range_minutes: number;
  ny_open_max_entries: number; ny_open_stop_loss_points: number; ny_open_take_profit_points: number;
  ny_open_basket_target: number; ny_open_daily_loss_limit: number; ny_open_entry_window_minutes: number;
};

export const robotSettingsQuery = queryOptions({
  queryKey: ["robot-settings"],
  queryFn: async (): Promise<RobotSettings> => {
    const result = await apiRequest<{settings:RobotSettings}>("/api/settings");
    return { ...result.settings, max_trades: Math.max(1, Math.min(10, Math.round(Number(result.settings.max_trades) || 3))), strategy: result.settings.strategy === "grid" ? "ny_open" : result.settings.strategy };
  },
});

export async function saveRobotSettings(patch: Partial<RobotSettings>) {
  if (patch.timeframe !== undefined) timeframeSchema.parse(patch.timeframe);
  if (patch.higher_timeframe !== undefined) higherTimeframeSchema.parse(patch.higher_timeframe);
  if (patch.break_even_trigger !== undefined && (!Number.isFinite(Number(patch.break_even_trigger)) || Number(patch.break_even_trigger) <= 0)) throw new Error("Break-even trigger must be greater than zero.");
  if (patch.scalper_frequency !== undefined) scalperFrequencySchema.parse(patch.scalper_frequency);
  if (patch.trade_direction !== undefined && !["auto","buy_only","sell_only"].includes(patch.trade_direction)) throw new Error("Choose a valid trade direction.");
  if (patch.bias_ma_type !== undefined && !["ema","sma"].includes(patch.bias_ma_type)) throw new Error("Choose EMA or SMA.");
  if (patch.risk_percent !== undefined && (!Number.isFinite(Number(patch.risk_percent)) || Number(patch.risk_percent) < 0.01 || Number(patch.risk_percent) > 100)) throw new Error("Setup Risk must be between 0.01 and 100 percent.");
  if (patch.lot_size !== undefined && (!Number.isFinite(Number(patch.lot_size)) || Number(patch.lot_size) < 0.01 || Number(patch.lot_size) > 100)) throw new Error("Lot size must be between 0.01 and 100 lots.");
  if (patch.stop_loss_points !== undefined && (!Number.isFinite(Number(patch.stop_loss_points)) || Number(patch.stop_loss_points) < 1 || Number(patch.stop_loss_points) > 10000000)) throw new Error("Stop-loss distance must be between 1 and 10,000,000 MT5 points.");
  if (patch.max_trades !== undefined && (!Number.isInteger(Number(patch.max_trades)) || Number(patch.max_trades) < 1 || Number(patch.max_trades) > 10)) throw new Error("Positions inside the OTE zone must be between 1 and 10.");
  if (patch.max_daily_entries_account !== undefined && (!Number.isInteger(Number(patch.max_daily_entries_account)) || Number(patch.max_daily_entries_account) < 0 || Number(patch.max_daily_entries_account) > 500)) throw new Error("Daily entry limit must be between 0 and 500 (0 = no limit).");
  if (patch.coordinator_poll_seconds !== undefined && (!Number.isInteger(Number(patch.coordinator_poll_seconds)) || Number(patch.coordinator_poll_seconds) < 5 || Number(patch.coordinator_poll_seconds) > 30)) throw new Error("EA polling interval must be between 5 and 30 seconds.");
  for (const [key,value] of [["breakeven_trigger_points",patch.breakeven_trigger_points],["breakeven_lock_in_points",patch.breakeven_lock_in_points]] as const) if (value !== undefined && (!Number.isFinite(Number(value)) || Number(value) < 0)) throw new Error(`${key} must be zero or greater.`);
  if (patch.strategy === "ny_open") {
    const positive = (value: unknown) => Number.isFinite(Number(value)) && Number(value) > 0;
    if (patch.ny_open_entry_method !== undefined && !["breakout", "immediate"].includes(patch.ny_open_entry_method)) throw new Error("Choose a valid New York entry method.");
    if (patch.ny_open_entry_offset_minutes !== undefined && ![0,1,2].includes(Number(patch.ny_open_entry_offset_minutes))) throw new Error("Choose 16:28, 16:29 or 16:30 SAST.");
    if (patch.ny_open_direction_filter !== undefined && !["htf","buy_only","sell_only"].includes(patch.ny_open_direction_filter)) throw new Error("Choose a valid direction filter.");
    if (!positive(patch.ny_open_stop_loss_points)) throw new Error("NY Open requires a stop loss greater than zero points.");
    if (!positive(patch.ny_open_take_profit_points)) throw new Error("NY Open requires a take profit greater than zero points.");
    if (!positive(patch.ny_open_daily_loss_limit)) throw new Error("NY Open requires a daily loss limit greater than zero in the account currency.");
    const range=Number(patch.ny_open_range_minutes), entries=Number(patch.ny_open_max_entries), window=Number(patch.ny_open_entry_window_minutes);
    if (!Number.isInteger(range)||range<1||range>30) throw new Error("Opening range must be between 1 and 30 minutes.");
    if (!Number.isInteger(entries)||entries<1||entries>10) throw new Error("Maximum NY Open entries must be between 1 and 10.");
    if (!Number.isInteger(window)||window<1||window>60) throw new Error("Entry window must be between 1 and 60 minutes.");
  }
  await apiRequest("/api/settings",{method:"PATCH",body:JSON.stringify(patch)});
}
