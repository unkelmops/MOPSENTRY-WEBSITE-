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
| `/api/settings` | GET/PATCH | Read or update robot settings |
| `/api/access` | GET | Read App Access entitlement |
| `/api/profile` | GET | Read owner/VPS entitlement flags |
| `/api/commands` | GET/POST | Read command status or queue START/STOP/CLOSE_ALL |
| `/api/activity` | GET/POST | Read or append activity events |
| `/api/vps/status` | GET | Check active VPS service |
| `/api/vps/orders` | GET/POST | Read or submit manual VPS order requests |
| `/functions/v1/mopsentry-ea-checkin` | POST | Authenticated EA heartbeat and settings sync |
| `/functions/v1/mopsentry-fundamental-history` | POST | Read cached economic release history |

Authenticated app requests use `Authorization: Bearer <session-token>`. Session tokens are random, expire after 30 days, and only their SHA-256 hashes are stored in D1. Passwords are PBKDF2-SHA256 hashes. Login and registration attempts are rate-limited per client IP.

## D1 migrations

- `migrations/0001_auth_rate_limits.sql` creates the authentication rate-limit table.
- `migrations/0002_user_roles.sql` adds the `role` and `vps_entitled` flags to users.

The migrations are also applied to the production `mopsentry-core` database.

## Access and operational notes

- New accounts receive a trading account, robot settings and a disabled App Access entitlement.
- App Access must be granted by an administrator before the EA can trade or receive trading commands.
- The owner role is a D1 user flag; do not expose an admin credential in either app.
- VPS order submission is manual intake only. It does not collect payment, send email, or provision a VPS.
- Email verification and self-service password reset are not yet configured. Do not advertise those flows until an email delivery service is connected.
- The EA check-in route authenticates with each user's unique `connection_key` in the JSON body. No project-wide API key is embedded in the EA.


## Isolated staging environment

The staging Worker is deployed separately as `mopsentry-api-staging` and binds only to the `mopsentry-staging` D1 database. Its Wrangler configuration is `wrangler.staging.toml`, and its source is `worker.staging.js`.

- Staging API: `https://mopsentry-api-staging.mopsentry-api.workers.dev`
- Staging D1: `mopsentry-staging`
- Staging Pages branch: `feature/cloudflare-staging-completion`
- The Pages preview environment variable `VITE_MOPSENTRY_API_URL` points to the staging Worker.
- The production Pages environment and production Worker/D1 binding are not changed by this staging setup.

Apply the baseline schema in `migrations/0000_baseline.sql` to a fresh staging D1 database before testing. Do not run this baseline against the existing production database.

### Owner administration (staging)

The staging Worker also exposes owner-only routes:

- `GET /api/admin/users`
- `PATCH /api/admin/users/:userId/access` with `{ "enabled": true|false }`
- `PATCH /api/admin/users/:userId/role` with `{ "role": "owner"|"user", "vps_entitled": true|false }`

The first staging owner must be promoted manually in the staging D1 console after registering a test account. Do not expose a public owner-bootstrap route. Revoking App Access also forces that user's robot settings to stopped; the EA check-in path continues to allow STOP delivery.
