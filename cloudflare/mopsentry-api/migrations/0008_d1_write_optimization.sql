-- Reduce D1 write amplification from per-heartbeat index updates and repetitive EA diagnostics.
-- The heartbeat index is not used by a query that filters only by last_heartbeat;
-- account lookups are keyed by user_id and the table is small.
DROP INDEX IF EXISTS trading_accounts_heartbeat_idx;

CREATE TABLE IF NOT EXISTS ea_diagnostic_throttle (
  user_id TEXT NOT NULL,
  code TEXT NOT NULL,
  symbol TEXT NOT NULL DEFAULT '',
  strategy TEXT NOT NULL DEFAULT '',
  last_logged_at TEXT NOT NULL,
  PRIMARY KEY (user_id, code, symbol, strategy)
);
