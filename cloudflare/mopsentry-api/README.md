# MOPSENTRY Cloudflare API

The website, native app and EA use the same Cloudflare Worker:

`https://mopsentry-api.mopsentry-api.workers.dev`

The Worker is deployed as `mopsentry-api` and uses the D1 database `mopsentry-core` through the `DB` binding.

## Routes

| Route | Method | Purpose |
|---|---|---|
| `/health` | GET | Worker and D1 health probe |
| `/api/auth/register` | POST | Create an account and session |
| `/api/auth/login` | POST | Sign in |
| `/api/auth/me` | GET | Validate the current bearer session |
| `/api/auth/logout` | POST | Revoke the current session |
| `/api/account` | GET/PATCH | Read or update the user's MT5 account profile |
| `/api/account/rotate-key` | POST | Rotate the per-account EA connection key |
| `/api/settings` | GET/PATCH | Read or update the signed-in user's robot settings |
| `/api/admin/users/:id/settings` | GET/PATCH | Owner-only student settings management |
| `/api/access` | GET | Read App Access entitlement |
| `/api/profile` | GET | Read owner/VPS entitlement flags |
| `/api/commands` | GET/POST | Read command status or queue START/STOP/CLOSE_ALL |
| `/api/activity` | GET/POST | Read or append activity events |
| `/api/vps/status` | GET | Check active VPS service |
| `/api/vps/orders` | GET/POST | Read or submit manual VPS order requests |
| `/functions/v1/mopsentry-ea-checkin` | POST | Authenticated EA heartbeat, settings sync and trade-counter reset handshake |
| `/functions/v1/mopsentry-ea-log` | POST | Event-driven EA diagnostics authenticated with the account connection key |
| `/api/admin/users/:id/reset-trade-counter` | POST | Owner-only, per-customer daily entry-counter reset request |
| `/api/admin/users/:id/diagnostics` | GET | Owner-only recent EA Expert diagnostics for one customer |
| `/functions/v1/mopsentry-fundamental-history` | POST | Read cached economic release history |

Authenticated app requests use `Authorization: Bearer <session-token>`. Session tokens are random, expire after 30 days, and only their SHA-256 hashes are stored in D1. Passwords are PBKDF2-SHA256 hashes. Login and registration attempts are rate-limited per client IP.

## D1 migrations

- `migrations/0001_auth_rate_limits.sql` creates the authentication rate-limit table.
- `migrations/0002_user_roles.sql` adds the `role` and `vps_entitled` flags to users.
- `migrations/0003_ea_student_settings.sql` adds EA-aligned settings that can be configured per student.
- `migrations/0004_trade_counter_and_ea_diagnostics.sql` adds the per-account reset handshake and event-driven Expert diagnostics.
- `migrations/0007_event_trading.sql` adds independent Event Trading settings; it does not alter Trend, Scalper or NY Open settings.
- The Worker Cron Trigger refreshes the high-impact USD calendar every five minutes; forecasts older than 20 minutes are not eligible for an automated event entry.

The migrations are also applied to the production `mopsentry-core` database.

## Access and operational notes

- New accounts receive a trading account, robot settings and a disabled App Access entitlement.
- App Access must be granted by an administrator before the EA can trade or receive trading commands.
- The owner role is a D1 user flag; do not expose an admin credential in either app.
- VPS order submission is manual intake only. It does not collect payment, send email, or provision a VPS.
- Email verification and self-service password reset are not yet configured. Do not advertise those flows until an email delivery service is connected.
- The EA check-in route authenticates with each user's unique `connection_key` in the JSON body. No project-wide API key is embedded in the EA.
