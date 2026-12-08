-- Keep the legacy Expo native app's robot_settings table aligned with the Cloudflare D1 schema.
ALTER TABLE public.robot_settings
  ADD COLUMN IF NOT EXISTS automated_stop_loss boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS stop_loss_points double precision NOT NULL DEFAULT 300;
