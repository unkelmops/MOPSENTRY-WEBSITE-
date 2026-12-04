-- Per-account daily entry counter reset handshake and event-driven EA diagnostics.
ALTER TABLE trading_accounts ADD COLUMN trade_entries_today INTEGER NOT NULL DEFAULT 0;
ALTER TABLE trading_accounts ADD COLUMN trade_counter_reset_epoch INTEGER NOT NULL DEFAULT 0;
ALTER TABLE trading_accounts ADD COLUMN trade_counter_reset_ack_epoch INTEGER NOT NULL DEFAULT 0;

CREATE TABLE ea_diagnostic_logs (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES user(id) ON DELETE CASCADE,
  event_id TEXT NOT NULL,
  severity TEXT NOT NULL CHECK(severity IN ('INFO','WARN','ERROR')),
  code TEXT NOT NULL,
  symbol TEXT NOT NULL DEFAULT '',
  strategy TEXT NOT NULL DEFAULT '',
  message TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  UNIQUE(user_id, event_id)
);

CREATE INDEX idx_ea_diagnostic_logs_user_created
  ON ea_diagnostic_logs(user_id, created_at DESC);
