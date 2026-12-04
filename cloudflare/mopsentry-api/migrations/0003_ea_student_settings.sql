-- Settings that are read directly by MOPSENTRY EA v1.93 and can be assigned per student.
ALTER TABLE robot_settings ADD COLUMN maintenance_mode INTEGER NOT NULL DEFAULT 0 CHECK(maintenance_mode IN (0,1));
ALTER TABLE robot_settings ADD COLUMN trade_direction TEXT NOT NULL DEFAULT 'auto' CHECK(trade_direction IN ('auto','buy_only','sell_only'));
ALTER TABLE robot_settings ADD COLUMN bias_ma_type TEXT NOT NULL DEFAULT 'ema' CHECK(bias_ma_type IN ('ema','sma'));
ALTER TABLE robot_settings ADD COLUMN scalper_strict_bias INTEGER NOT NULL DEFAULT 1 CHECK(scalper_strict_bias IN (0,1));
ALTER TABLE robot_settings ADD COLUMN stop_loss_range_percent REAL NOT NULL DEFAULT 10.0;
ALTER TABLE robot_settings ADD COLUMN max_daily_entries_account INTEGER NOT NULL DEFAULT 5;
ALTER TABLE robot_settings ADD COLUMN coordinator_poll_seconds INTEGER NOT NULL DEFAULT 10;
ALTER TABLE robot_settings ADD COLUMN breakeven_trigger_points REAL NOT NULL DEFAULT 300.0;
ALTER TABLE robot_settings ADD COLUMN breakeven_lock_in_points REAL NOT NULL DEFAULT 30.0;
