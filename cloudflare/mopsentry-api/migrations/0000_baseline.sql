-- MOPSENTRY Cloudflare D1 baseline schema
-- Fresh staging database only. No production data is included.
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS user (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE COLLATE NOCASE,
  emailVerified INTEGER NOT NULL DEFAULT 0,
  image TEXT,
  createdAt INTEGER NOT NULL,
  updatedAt INTEGER NOT NULL,
  role TEXT NOT NULL DEFAULT 'user',
  vps_entitled INTEGER NOT NULL DEFAULT 0 CHECK(vps_entitled IN (0,1))
);

CREATE TABLE IF NOT EXISTS account (
  id TEXT PRIMARY KEY,
  accountId TEXT NOT NULL,
  providerId TEXT NOT NULL,
  userId TEXT NOT NULL REFERENCES user(id) ON DELETE CASCADE,
  accessToken TEXT,
  refreshToken TEXT,
  idToken TEXT,
  accessTokenExpiresAt INTEGER,
  refreshTokenExpiresAt INTEGER,
  scope TEXT,
  password TEXT,
  createdAt INTEGER NOT NULL,
  updatedAt INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS account_user_id_idx ON account(userId);

CREATE TABLE IF NOT EXISTS session (
  id TEXT PRIMARY KEY,
  expiresAt INTEGER NOT NULL,
  token TEXT NOT NULL UNIQUE,
  createdAt INTEGER NOT NULL,
  updatedAt INTEGER NOT NULL,
  ipAddress TEXT,
  userAgent TEXT,
  userId TEXT NOT NULL REFERENCES user(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS session_user_id_idx ON session(userId);

CREATE TABLE IF NOT EXISTS verification (
  id TEXT PRIMARY KEY,
  identifier TEXT NOT NULL,
  value TEXT NOT NULL,
  expiresAt INTEGER NOT NULL,
  createdAt INTEGER,
  updatedAt INTEGER
);
CREATE INDEX IF NOT EXISTS verification_identifier_idx ON verification(identifier);

CREATE TABLE IF NOT EXISTS auth_rate_limits (
  bucket TEXT PRIMARY KEY,
  window_started_at INTEGER NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0,
  blocked_until INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS auth_rate_limits_blocked_until_idx ON auth_rate_limits(blocked_until);

CREATE TABLE IF NOT EXISTS app_access_entitlements (
  user_id TEXT PRIMARY KEY REFERENCES user(id) ON DELETE CASCADE,
  enabled INTEGER NOT NULL DEFAULT 0 CHECK(enabled IN (0,1)),
  granted_at TEXT,
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE TABLE IF NOT EXISTS trading_accounts (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL UNIQUE REFERENCES user(id) ON DELETE CASCADE,
  platform TEXT NOT NULL DEFAULT 'mt5' CHECK(platform IN ('mt4','mt5')),
  broker_server TEXT NOT NULL DEFAULT '',
  login TEXT NOT NULL DEFAULT '',
  connection_key TEXT NOT NULL UNIQUE,
  status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','connected','disconnected')),
  last_heartbeat TEXT,
  balance REAL,
  equity REAL,
  account_currency TEXT,
  ea_state TEXT,
  ea_state_at TEXT,
  ea_version TEXT,
  open_trades TEXT NOT NULL DEFAULT '[]',
  pending_orders TEXT NOT NULL DEFAULT '[]',
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  open_trade_count INTEGER NOT NULL DEFAULT 0,
  pending_order_count INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS trading_accounts_connection_key_idx ON trading_accounts(connection_key);
CREATE INDEX IF NOT EXISTS trading_accounts_heartbeat_idx ON trading_accounts(last_heartbeat);

CREATE TABLE IF NOT EXISTS robot_settings (
  user_id TEXT PRIMARY KEY REFERENCES user(id) ON DELETE CASCADE,
  is_running INTEGER NOT NULL DEFAULT 0 CHECK(is_running IN (0,1)),
  lot_size REAL NOT NULL DEFAULT 0.10,
  risk_percent REAL NOT NULL DEFAULT 1.0,
  max_trades INTEGER NOT NULL DEFAULT 5,
  strategy TEXT NOT NULL DEFAULT 'trend' CHECK(strategy IN ('trend','scalper','grid','ny_open')),
  pairs TEXT NOT NULL DEFAULT '["EURUSD","GBPUSD","XAUUSD"]',
  alerts_enabled INTEGER NOT NULL DEFAULT 1 CHECK(alerts_enabled IN (0,1)),
  timeframe TEXT NOT NULL DEFAULT 'M5' CHECK(timeframe IN ('M1','M5','M15','M30','H1','H4','D1')),
  higher_timeframe TEXT NOT NULL DEFAULT 'H4' CHECK(higher_timeframe IN ('M1','M5','M15','M30','H1','H4','D1')),
  scalper_frequency TEXT NOT NULL DEFAULT 'standard' CHECK(scalper_frequency IN ('standard','aggressive')),
  break_even_enabled INTEGER NOT NULL DEFAULT 0 CHECK(break_even_enabled IN (0,1)),
  break_even_trigger REAL NOT NULL DEFAULT 10.0,
  ny_open_entry_method TEXT NOT NULL DEFAULT 'breakout',
  ny_open_entry_offset_minutes INTEGER NOT NULL DEFAULT 0,
  ny_open_direction_filter TEXT NOT NULL DEFAULT 'htf',
  ny_open_range_minutes INTEGER NOT NULL DEFAULT 5,
  ny_open_max_entries INTEGER NOT NULL DEFAULT 1,
  ny_open_stop_loss_points REAL NOT NULL DEFAULT 0,
  ny_open_take_profit_points REAL NOT NULL DEFAULT 0,
  ny_open_basket_target REAL NOT NULL DEFAULT 0,
  ny_open_daily_loss_limit REAL NOT NULL DEFAULT 0,
  ny_open_entry_window_minutes INTEGER NOT NULL DEFAULT 15,
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE TABLE IF NOT EXISTS robot_commands (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES user(id) ON DELETE CASCADE,
  command TEXT NOT NULL CHECK(command IN ('START','STOP','CLOSE_ALL')),
  status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','delivered','confirmed','failed')),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  delivered_at TEXT,
  confirmed_at TEXT
);
CREATE INDEX IF NOT EXISTS robot_commands_user_status_idx ON robot_commands(user_id,status,created_at);

CREATE TABLE IF NOT EXISTS mopsentry_activity_log (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES user(id) ON DELETE CASCADE,
  event_type TEXT NOT NULL CHECK(length(event_type) BETWEEN 1 AND 80),
  status TEXT NOT NULL DEFAULT 'saved' CHECK(status IN ('saved','queued','acknowledged','failed','info')),
  message TEXT NOT NULL CHECK(length(message) BETWEEN 1 AND 500),
  details TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX IF NOT EXISTS mopsentry_activity_user_created_idx ON mopsentry_activity_log(user_id,created_at DESC);

CREATE TABLE IF NOT EXISTS mt5_direct_connections (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES user(id) ON DELETE CASCADE,
  platform TEXT NOT NULL DEFAULT 'MT5' CHECK(platform='MT5'),
  broker_server TEXT NOT NULL,
  account_login TEXT NOT NULL,
  account_name TEXT,
  broker_name TEXT,
  account_currency TEXT,
  leverage TEXT,
  connection_status TEXT NOT NULL DEFAULT 'pending' CHECK(connection_status IN ('pending','connecting','connected','disconnected','error')),
  access_mode TEXT NOT NULL DEFAULT 'investor' CHECK(access_mode='investor'),
  balance REAL,
  equity REAL,
  margin REAL,
  free_margin REAL,
  margin_level REAL,
  open_positions TEXT NOT NULL DEFAULT '[]',
  pending_orders TEXT NOT NULL DEFAULT '[]',
  recent_history TEXT NOT NULL DEFAULT '[]',
  last_sync_at TEXT,
  last_error TEXT,
  bridge_instance_id TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  UNIQUE(user_id,broker_server,account_login)
);

CREATE TABLE IF NOT EXISTS vps_orders (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES user(id) ON DELETE CASCADE,
  product_code TEXT NOT NULL DEFAULT 'managed_vps_monthly' CHECK(product_code='managed_vps_monthly'),
  amount_minor INTEGER NOT NULL CHECK(amount_minor > 0),
  currency TEXT NOT NULL DEFAULT 'ZAR' CHECK(currency='ZAR'),
  billing_interval TEXT NOT NULL DEFAULT 'month' CHECK(billing_interval='month'),
  status TEXT NOT NULL DEFAULT 'request_received' CHECK(status IN ('request_received','under_review','awaiting_payment','payment_verified','pending_payment','paid','provisioning','active','past_due','suspended','cancelled','rejected','failed')),
  payment_provider TEXT,
  provider_checkout_id TEXT,
  provider_payment_id TEXT,
  current_period_start TEXT,
  current_period_end TEXT,
  cancel_at_period_end INTEGER NOT NULL DEFAULT 0 CHECK(cancel_at_period_end IN (0,1)),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  order_reference TEXT NOT NULL UNIQUE,
  customer_email TEXT,
  customer_name TEXT,
  customer_phone TEXT,
  package_code TEXT,
  package_name TEXT,
  term_months INTEGER CHECK(term_months IS NULL OR term_months IN (3,6,12)),
  monthly_amount_minor INTEGER CHECK(monthly_amount_minor IS NULL OR monthly_amount_minor > 0),
  customer_notes TEXT,
  email_status TEXT NOT NULL DEFAULT 'not_configured' CHECK(email_status IN ('not_configured','sent','failed'))
);
CREATE INDEX IF NOT EXISTS vps_orders_user_status_idx ON vps_orders(user_id,status,created_at DESC);

CREATE TABLE IF NOT EXISTS vps_order_events (
  id TEXT PRIMARY KEY,
  order_id TEXT NOT NULL REFERENCES vps_orders(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES user(id) ON DELETE CASCADE,
  event_type TEXT NOT NULL,
  from_status TEXT,
  to_status TEXT,
  message TEXT,
  actor_user_id TEXT REFERENCES user(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX IF NOT EXISTS vps_order_events_order_created_idx ON vps_order_events(order_id,created_at DESC);
CREATE INDEX IF NOT EXISTS vps_order_events_user_created_idx ON vps_order_events(user_id,created_at DESC);

CREATE TABLE IF NOT EXISTS vps_instances (
  id TEXT PRIMARY KEY,
  order_id TEXT NOT NULL UNIQUE REFERENCES vps_orders(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES user(id) ON DELETE CASCADE,
  provider_name TEXT,
  provider_instance_id TEXT,
  region TEXT,
  hostname TEXT,
  status TEXT NOT NULL DEFAULT 'requested' CHECK(status IN ('requested','provisioning','active','suspended','cancelled','error')),
  mt5_terminal_count INTEGER NOT NULL DEFAULT 1 CHECK(mt5_terminal_count=1),
  provisioned_at TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX IF NOT EXISTS vps_instances_user_idx ON vps_instances(user_id);

CREATE TABLE IF NOT EXISTS vps_payment_events (
  id TEXT PRIMARY KEY,
  provider TEXT NOT NULL,
  provider_event_id TEXT NOT NULL,
  event_type TEXT NOT NULL,
  payload TEXT NOT NULL DEFAULT '{}',
  received_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  processed_at TEXT,
  processing_error TEXT,
  UNIQUE(provider,provider_event_id)
);

CREATE TABLE IF NOT EXISTS vps_payment_transactions (
  id TEXT PRIMARY KEY,
  order_id TEXT NOT NULL REFERENCES vps_orders(id) ON DELETE CASCADE,
  provider TEXT NOT NULL,
  provider_reference TEXT,
  amount_minor INTEGER NOT NULL CHECK(amount_minor > 0),
  currency TEXT NOT NULL DEFAULT 'ZAR' CHECK(currency='ZAR'),
  status TEXT NOT NULL DEFAULT 'created' CHECK(status IN ('created','pending','paid','failed','refunded','cancelled')),
  checkout_url TEXT,
  idempotency_key TEXT NOT NULL UNIQUE,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  paid_at TEXT
);
CREATE INDEX IF NOT EXISTS vps_payment_transactions_order_idx ON vps_payment_transactions(order_id,created_at DESC);

CREATE TABLE IF NOT EXISTS fundamental_event_history (
  event_id TEXT PRIMARY KEY,
  series_key TEXT NOT NULL,
  currency TEXT NOT NULL CHECK(currency='USD'),
  impact TEXT NOT NULL,
  title TEXT NOT NULL,
  event_time TEXT NOT NULL,
  period TEXT,
  previous_value TEXT NOT NULL DEFAULT '',
  forecast_value TEXT NOT NULL DEFAULT '',
  actual_value TEXT NOT NULL DEFAULT '',
  event_status TEXT NOT NULL DEFAULT 'scheduled',
  source TEXT NOT NULL DEFAULT 'ShowMyTrades economic calendar',
  first_seen_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  last_seen_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  actual_recorded_at TEXT,
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX IF NOT EXISTS fundamental_event_history_series_time_idx ON fundamental_event_history(series_key,event_time DESC);

CREATE TABLE IF NOT EXISTS fundamental_sync_state (
  id TEXT PRIMARY KEY CHECK(id='usd-high-impact'),
  last_synced_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
