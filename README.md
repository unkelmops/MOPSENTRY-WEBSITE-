# MOPSENTRY Website

Public browser frontend for MOPSENTRY.

## Architecture

- **Hosting:** Cloudflare Pages project `mopsentry-website`; production deploys from `main`.
- **Frontend:** React, TanStack Start in SPA mode, Vite and Tailwind CSS.
- **Build:** `bun run build`; Cloudflare Pages publishes `dist/client`.
- **Backend:** Cloudflare Worker `mopsentry-api` with the D1 database `mopsentry-core`.
- **API base URL:** `https://mopsentry-api.mopsentry-api.workers.dev` (overridable with `VITE_MOPSENTRY_API_URL`).
- **Native app:** Expo/React Native source is in `native-app/` and uses the same Cloudflare API.
- **EA:** The MT5 EA checks in to the Cloudflare Worker using the user's connection key.

## Local development

1. Install Bun.
2. Copy `.env.example` to `.env` if you need to override the API URL.
3. Run `bun install --frozen-lockfile`.
4. Run `bun run dev`.

## Build and tests

Run `bun run test`, `bun run build`, and `bunx tsc --noEmit`.

Cloudflare Pages builds from the repository root on the `main` branch and publishes `dist/client`. The Vite base path supports both the Pages domain root and the historical GitHub Pages project path.

## Cloudflare backend

The Worker source and D1 migrations are in `cloudflare/mopsentry-api/`. See [the API deployment and operations guide](cloudflare/mopsentry-api/README.md) for routes, authentication, D1 setup and access requirements.

The historical `supabase/` directory is retained only as an archive of the former backend schema. Do not deploy it or configure Supabase credentials for this project.

## Operational limitations

- New accounts are created with App Access disabled until an administrator grants access.
- Email verification and self-service password reset are not configured.
- VPS requests are manual intake only; the website does not collect payment or automatically provision a VPS.
