-- Independent Event Trading configuration. It does not alter robot_settings or the Trend/Scalper/NY Open strategy settings.
CREATE TABLE IF NOT EXISTS event_trading_settings (
  user_id TEXT PRIMARY KEY REFERENCES user(id) ON DELETE CASCADE,
  enabled INTEGER NOT NULL DEFAULT 0 CHECK(enabled IN (0,1)),
  event_types TEXT NOT NULL DEFAULT '["CPI","NFP"]',
  symbol TEXT NOT NULL DEFAULT 'XAUUSD' CHECK(symbol IN ('XAUUSD','NAS100','US30','BTCUSD')),
  entry_seconds_before INTEGER NOT NULL DEFAULT 20 CHECK(entry_seconds_before BETWEEN 1 AND 300),
  full_margin INTEGER NOT NULL DEFAULT 0 CHECK(full_margin IN (0,1)),
  lot_size REAL NOT NULL DEFAULT 0.01 CHECK(lot_size > 0),
  position_count INTEGER NOT NULL DEFAULT 1 CHECK(position_count BETWEEN 1 AND 10),
  profit_target REAL NOT NULL DEFAULT 100 CHECK(profit_target > 0),
  breakeven_trigger REAL NOT NULL DEFAULT 100 CHECK(breakeven_trigger > 0),
  breakeven_buffer REAL NOT NULL DEFAULT 0 CHECK(breakeven_buffer >= 0),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
