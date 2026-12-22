# MOPSENTRY EA strategy integration contract

The web and native apps send settings to the MT5 EA. The EA is the only component that executes trades. A UI option marked **Coming Soon** is a preview only and must never be sent as an active strategy value.

## Supported customer strategy choices

- **Trend → Standard Trend** sends `strategy: "trend"` and `scalper_frequency: "standard"`. This retains the original Trend engine.
- **Trend → Aggressive Trend** sends `strategy: "scalper"` and `scalper_frequency: "aggressive"`. This retains the existing faster Scalper engine under the customer-facing Trend family.
- **Rapid** is displayed as **NEW · COMING SOON**. It is disabled and is not persisted or sent to the EA until its independent entry and risk logic has been designed, implemented, compiled and tested.
- Retired legacy strategy values are normalised to `trend` when settings are read. The API accepts only `trend` and `scalper` for active customer settings.

## Cloudflare integration

- Keep the existing EA check-in endpoint and connection-key authentication.
- Keep START/STOP and existing check-in cadence unchanged.
- Keep timeframe, higher-timeframe, lot size, risk, pair selection, max-trades, alerts, break-even and protection settings.
- Keep `scalper_frequency` as a compatibility field used internally to select the aggressive cadence; do not expose proprietary engine details or execution filters in the customer UI.
- Do not put private Worker or database credentials in the website or native client.

## Trend — Standard

- Use the existing Fibonacci retracement framework and higher-timeframe moving-average direction filter.
- Require the last completed analysis-timeframe candle to close in the intended direction before placing entries.
- Preserve the original Trend pending-order levels, duplicate checks, trade caps and broker validation.
- Preserve existing pending orders when Fibonacci levels recalculate, subject to existing order-safety rules.
- Use order comment: `MOPSENTRY - TREND`.

## Trend — Aggressive

- Use the existing Scalper engine, surfaced to customers as **Aggressive Trend**.
- Preserve its faster Fibonacci-based entry levels and no additional Trend candle-close confirmation.
- Use the existing aggressive evaluation cadence.
- Keep duplicate-order, broker validation and account safety checks.
- Use order comment: `MOPSENTRY - SCALPER`.

## Rapid

- Rapid is a separate strategy and is not an alias for any previous strategy.
- No Rapid trading function is active in the EA yet.
- Do not allow the API, app or EA to treat `rapid` as a valid live strategy until the independent strategy is implemented and verified.

## Shared order safety and protection

- Enforce the per-symbol max-trades setting and account-wide daily-entry and simultaneous positions-plus-pending-orders limits.
- Re-check available capacity before every order in a multi-order setup.
- Preserve break-even settings and broker stop/freeze-distance validation, retry behaviour and diagnostic logs.
- Preserve symbol suffix matching, coordinator/worker behaviour, status reporting and Cloudflare connection-key authentication.

## Required verification before release

1. Compile the EA production and Strategy Tester sources in MetaEditor.
2. Verify Standard Trend keeps its candle-close confirmation and original entry behaviour.
3. Verify Aggressive Trend uses the existing Scalper engine and aggressive evaluation cadence.
4. Confirm retired legacy strategy values load as Trend and are not returned to the app as selectable strategies.
5. Confirm Rapid is not saved or transmitted as an active EA strategy.
6. Confirm Cloudflare check-in, strategy selection, timeframe, pair selection, break-even settings and START/STOP still work without extra polling.
