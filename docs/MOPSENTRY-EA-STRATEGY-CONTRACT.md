# MOPSENTRY EA strategy integration contract

This document records the agreed behaviour the MT5 EA must implement. The web app can display and send settings, but it does not execute trades. Do not treat these requirements as implemented in MQL5 until the EA source is updated and tested.

## Existing integration to preserve

- Keep the existing EA check-in endpoint and its connection-key authentication.
- Keep the current settings response fields: `is_running` (as `running`), `strategy`, `timeframe`, `higher_timeframe`, `scalper_frequency`, `lot_size`, `risk_percent`, `max_trades`, `pairs`, `alerts_enabled`, break-even settings, and NY Open settings.
- Keep existing START/STOP behaviour and current database command contract unless the EA and app are deliberately migrated together.
- Do not put Supabase service-role credentials or other private secrets in the mobile/web client.
- App settings are delivered on the EA's next check-in; do not promise a fixed update time unless the EA's polling interval is confirmed.

## Strategy requirements

### Trend

- Retain the existing Fibonacci retracement framework.
- Keep the trend-direction filter and price-action requirements.
- Require the signal candle to close in the intended trade direction before submitting an entry.
- Track consecutive completed losing Trend positions per symbol. After two consecutive losses, cancel that symbol's pending Trend orders and arm a reversal assessment.
- Do not reverse on the loss count alone. Require both an opposite completed-candle HTF EMA bias and a completed analysis-timeframe close beyond the prior swing boundary before placing pending orders in the opposite direction. A non-losing completed Trend position resets the loss streak.
- Keep this reversal mechanism Trend-only. Do not change the existing Scalper entry logic or NY Open session logic.
- Use order comment: `MOPSENTRY - TREND`.

### Scalper

- Retain the faster, more aggressive version of the existing Fibonacci-based entry framework.
- Do not add the Trend strategy's extra candle-close confirmation.
- Still enforce the shared trade cap and duplicate-entry protection.
- Use order comment: `MOPSENTRY - SCALPER`.

### NY Open

- The website strategy value is `ny_open`; legacy `grid` values are accepted as an alias during migration.
- Use the New York cash-open session and the configured South African session time/offset.
- Support the configured opening-range length, breakout or immediate entry method, HTF direction filter, entry window, stop loss, take profit, per-session entry limit, basket target and daily loss limit.
- Keep the strategy's protective stop and daily loss guard. The current EA implementation restricts NY Open execution to MT5 demo accounts.
- Use order comment: `MOPSENTRY - NY OPEN`.

## Shared order safety rules

## Timeframe and scalper-frequency settings

- The check-in response supplies `timeframe` for entry/swing analysis and `higher_timeframe` for the separate HTF direction filter. Both use the supported MQL timeframe values; the HTF options are `M5`, `M15`, `M30`, `H1`, `H4`, and `D1`.
- Use the selected entry timeframe for swing detection, signal candles and setup evaluation. Use the selected higher timeframe for the EMA bias filter.
- The EA evaluates the HTF bias from completed HTF candles so the direction does not flip during a still-forming candle.
- The response adds `scalper_frequency`: `standard` or `aggressive`. Standard evaluates on completed analysis bars; aggressive rechecks the confirmed Scalper setup on ticks. Both modes retain the same direction, candle, duplicate-order, broker and account-limit checks.
- Aggressive must not raise `lot_size`, `risk_percent`, or `max_trades`, disable duplicate protection, remove stop losses, or bypass broker validation.
- Older EAs may ignore these fields. Saving them is not confirmation that the EA has applied them.

## Shared order safety rules (continued)

- Check the cap before placing any market or pending order and re-check remaining capacity before each order in a multi-order setup.
- The app's `max_trades` setting is the per-symbol MOPSENTRY cap, counting that symbol's open positions plus pending orders.
- The EA also has separate account-wide MOPSENTRY safety limits: daily entry count and simultaneous open positions plus pending orders across all symbols/charts on the same MT5 account. Unrelated manual trades and other EAs are excluded by the MOPSENTRY magic number.
- When a Fibonacci level changes, modify the matching existing pending order instead of adding a duplicate. Remove a level's stale pending order when its recalculated limit price is no longer valid. Cancel pending orders from the previous strategy when the strategy changes.
- Keep strategy comments consistent on both market and pending orders.
- Break-even uses `breakeven_enabled`, `breakeven_profit_target` (account-currency floating-profit trigger) and `breakeven_buffer` (points beyond entry). It must only improve an existing stop, respect broker stop/freeze distances, retry when the requested stop is not yet valid, and log rejected modifications.
- Preserve stop-loss/take-profit, broker validation, remote-control and status-reporting behaviour.

## Required verification before live use

1. Compile the EA in MetaEditor with no errors.
2. In Strategy Tester, select the strategy and higher timeframe independently; verify Trend confirmation and the unchanged Scalper entry rules.
3. Verify NY Open session timing, opening-range/breakout behaviour and its demo-account restriction.
4. Verify Fibonacci pending orders refresh when levels change, stale invalid levels are removed, and duplicates are not created.
5. Verify account-wide daily and active-trade limits, plus the per-symbol cap, are never exceeded.
6. Verify each strategy's order comment exactly matches the labels above and both Scalper frequency modes retain all safety filters.
7. Verify Cloudflare check-in delivers the timeframe, higher timeframe, strategy and risk settings, and START/STOP still behave as before.
8. Compile with no MetaEditor errors and repeat the historical tests on a demo account before any operational use.