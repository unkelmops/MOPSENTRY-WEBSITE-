# Cloudflare authentication email delivery

MOPSENTRY authentication now runs through the Cloudflare Worker and D1 database. The Worker supports one-time password resets at `POST /api/auth/reset-password`, but it does not send email by itself.

## Current migration process

- Existing Supabase password hashes are not imported.
- The existing customer accounts are preserved in Cloudflare D1.
- Each migrated customer receives a one-time reset link generated for their email address.
- The reset link expires after seven days and can be used once.
- Customers set a new password on the MOPSENTRY website, then sign in normally.
- Do not place reset tokens or passwords in source control, public logs, or shared spreadsheets.

## Automatic email delivery

Automatic email delivery still needs a verified sender domain and a transactional email provider. Configure the provider as a Cloudflare Worker secret/binding and send reset messages from a server-side Worker route. Never expose SMTP/API credentials in the frontend or repository.

Until that provider is configured, reset links must be distributed privately to each customer by an authorized MOPSENTRY administrator. Do not disable the legacy Supabase project until all migrated customers can sign in and EA check-ins have been verified against Cloudflare.
