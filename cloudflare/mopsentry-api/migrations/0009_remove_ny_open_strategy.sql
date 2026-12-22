-- Remove the retired NY Open strategy settings from existing D1 databases.
ALTER TABLE robot_settings DROP COLUMN ny_open_entry_method;
ALTER TABLE robot_settings DROP COLUMN ny_open_entry_offset_minutes;
ALTER TABLE robot_settings DROP COLUMN ny_open_direction_filter;
ALTER TABLE robot_settings DROP COLUMN ny_open_range_minutes;
ALTER TABLE robot_settings DROP COLUMN ny_open_max_entries;
ALTER TABLE robot_settings DROP COLUMN ny_open_stop_loss_points;
ALTER TABLE robot_settings DROP COLUMN ny_open_take_profit_points;
ALTER TABLE robot_settings DROP COLUMN ny_open_basket_target;
ALTER TABLE robot_settings DROP COLUMN ny_open_daily_loss_limit;
ALTER TABLE robot_settings DROP COLUMN ny_open_entry_window_minutes;
