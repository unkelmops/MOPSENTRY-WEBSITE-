# MOPSENTRY EA strategy integration contract

This document records the website-to-EA compatibility contract. The web app sends configuration and remote commands; the MT5 EA performs trading. A website setting is not proof that an EA build has applied it until that build is compiled and tested.

## Existing Cloudflare integration to preserve

- Keep the existing EA check-in endpoint and connection-key authentication.
- Keep the existing check-in response fields and START/STOP command contract.
- Preserve strategy values: `trend`, `scalper`, and `ny_open`. Legacy `grid` values continue to map to `ny_open` during migration.
- Preserve timeframe, higher-timeframe, lot size, risk, pair selection, max-trades, alerts, break-even and NY Open settings.
- Keep `scalper_frequency` as a legacy compatibility field. The website no longer exposes an aggressive-frequency control; the v1.85 EA ignores any stored value and always uses the original v1.77 completed-bar cadence.
- Do not add check-in frequency or additional polling. Settings are received on the EA's existing next check-in.
- Do not put private Worker or database credentials in the website or native client.

## Trend — restore v1.77 behaviour

- Use the existing Fibonacci retracement framework and higher-timeframe moving-average direction filter.
- Use the same direction calculation for Trend and Scalper as v1.77.
- Trend requires the last completed analysis-timeframe candle to close in the intended direction before placing entries.
- Place up to two retracement pending orders using the original v1.77 levels.
- Do not track consecutive losses, arm an automatic reversal, or add a separate structure-break reversal confirmation.
- Do not cancel or modify existing pending orders merely because a new Fibonacci calculation produces different levels. Keep existing orders; add only valid missing levels subject to duplicate and trade-cap checks.
- Use order comment: `MOPSENTRY - TREND`.

## Scalper — restore v1.77 behaviour

- Use the same higher-timeframe direction calculation as Trend and v1.77.
- Keep the original faster Fibonacci-based entry levels and up to three pending orders.
- Do not require Trend's additional candle-close confirmation.
- Evaluate on the original completed analysis-timeframe bar cadence. The legacy `scalper_frequency` field is ignored; even an older stored `aggressive` value cannot change the EA's entry cadence.
- Keep duplicate-order, broker validation and account safety checks.
- Do not add loss-based reversal logic to Scalper.
- Use order comment: `MOPSENTRY - SCALPER`.

## NY Open

- Leave the existing NY Open strategy and its website controls unchanged in this update.
- Preserve its existing SAST time, opening-range/breakout or immediate-entry options, direction filter, entry window, stop loss, take profit, session entry limit, basket target and daily loss protection.
- Do not redesign it as Breakout & Retest yet.
- Use order comment: `MOPSENTRY - NY OPEN`.

## Shared order safety and protection

- Enforce the per-symbol max-trades setting and the account-wide daily-entry and simultaneous positions-plus-pending-orders limits.
- Re-check available capacity before every order in a multi-order setup.
- Keep existing pending orders when Fibonacci levels recalculate; do not move or replace them automatically.
- Preserve break-even settings: `breakeven_enabled`, `breakeven_profit_target` and `breakeven_buffer`.
- Preserve broker stop/freeze-distance validation, retry behaviour and diagnostic logs for break-even changes.
- Preserve symbol suffix matching, coordinator/worker behaviour, status reporting and Cloudflare connection-key authentication.

## Required verification

1. Compile both Cloudflare production and Strategy Tester EA sources in MetaEditor.
2. Verify Trend matches v1.77: same HTF direction, candle-close confirmation and two Fibonacci entries.
3. Verify Scalper matches v1.77: same HTF direction, no extra candle-close confirmation and up to three entries.
4. Confirm two losing Trend trades do not trigger an automatic reversal.
5. Confirm existing pending orders remain in place when Fibonacci levels recalculate.
6. Confirm NY Open is unchanged.
7. Confirm Cloudflare check-in, strategy selection, timeframe, pair selection, break-even settings and START/STOP still work without extra polling.
