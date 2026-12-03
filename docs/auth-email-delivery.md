# MOPSENTRY password reset email delivery

MOPSENTRY authentication runs through the Cloudflare Worker and D1 database. The Worker supports one-time password resets at `POST /api/auth/reset-password`.

## Request and completion flow

- `POST /api/auth/request-password-reset` accepts an email address and responds with a generic message so account existence is not disclosed.
- For a registered account, the Worker creates a cryptographically random token, stores only its SHA-256 hash in the existing `verification` table, and expires it after 30 minutes.
- The Worker sends a link to the MOPSENTRY website. The link is single-use; successful password reset deletes the verification record and invalidates existing sessions.
- The website's Forgot password form requests the email and its reset form completes the password change through the Cloudflare API.

## Gmail sender configuration

The Worker expects these Production variables:

- `GMAIL_USER` — the Gmail address used as the sender.
- `MAIL_APP_PASSWORD` — a Google App Password stored as a Cloudflare Secret.

The implementation connects to `smtp.gmail.com:465` using TLS through the Workers TCP socket API. Never put the App Password in source control, frontend code, logs, or a normal text variable.

## Rollout and verification

- Test first with the MOPSENTRY owner account.
- Confirm delivery, link expiry, single-use behavior, and successful sign-in before sending instructions to other customers.
- Do not send bulk reset messages automatically; customers should request their own reset links.
- Do not disable the legacy Supabase project until native-app authentication and EA check-ins have been validated against Cloudflare.
