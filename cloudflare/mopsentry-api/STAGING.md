# MOPSENTRY staging environment

This branch uses the isolated `mopsentry-api-staging` Worker and `mopsentry-staging` D1 database. It contains schema only; no production customer rows were copied. Cloudflare Pages preview builds use `VITE_MOPSENTRY_API_URL=https://mopsentry-api-staging.mopsentry-api.workers.dev`. Production `main` remains unchanged and continues on its current backend until an explicit cutover approval.
