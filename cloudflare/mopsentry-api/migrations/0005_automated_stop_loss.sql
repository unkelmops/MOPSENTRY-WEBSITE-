-- Website-controlled automated SL toggle and shared points distance.
ALTER TABLE robot_settings ADD COLUMN automated_stop_loss INTEGER NOT NULL DEFAULT 1;
ALTER TABLE robot_settings ADD COLUMN stop_loss_points REAL NOT NULL DEFAULT 300;
