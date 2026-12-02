# MOPSENTRY Website

Public browser-facing frontend for MOPSENTRY.

## Architecture
- **Hosting:** Cloudflare Pages, connected to this GitHub repository. Commits to `main` are production deployments.
- **Frontend:** React + TanStack Start SPA mode + Tailwind.
- **Build:** `bun run build`; Cloudflare Pages output directory: `.output/public`.
- **Backend:** Personal Supabase project and authenticated Edge Functions.
- **Native app:** The Expo/React Native project lives in `native-app/` and has its own package and setup instructions.
- **Auth routing:** Web and native redirects are deferred until Supabase auth callbacks finish, avoiding nested auth-lock requests.
- **EA services:** Remain in the private MOPSENTRY repository and Supabase. This repository does not contain the EA source, service-role keys, or database passwords.

## Local development
1. Install Bun.
2. Copy `.env.example` to `.env`.
3. Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY`.
4. Run `bun install --frozen-lockfile`.
5. Run `bun run dev`.

For the Expo app, follow `native-app/README.md` and use its separate `.env.example`.

## Build and tests
Run `bun run test` and `bun run build`.

Cloudflare Pages builds from the repository root on the `main` branch and publishes `.output/public`. All repository paths are included in production deployment triggers. The Vite base path is selected by the build environment so the GitHub Pages build can retain its project subpath while Cloudflare serves from the domain root.

## Backend deployment note
Cloudflare Pages hosts the static SPA. It does not run TanStack server/API routes. Deploy Edge Functions to Supabase and any server-only routes to a supported server host.

## Cloudflare environment
Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` in the Cloudflare Pages production environment. These are the browser-safe Supabase connection settings; do not use a service-role or secret key.

## Security
The browser uses only a Supabase publishable key. Publishable keys are designed for browser use; all database access must remain protected by Row Level Security. Never commit a Supabase secret/service-role key, broker password, private API token, or `.env` file.
