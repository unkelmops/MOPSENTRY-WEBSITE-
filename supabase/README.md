# Legacy database migration archive

This directory contains historical schema and migration records retained for reference only.

**Do not deploy these migrations or use this directory as a runtime backend.** MOPSENTRY's active backend is Cloudflare Workers plus the `mopsentry-core` D1 database. The active Worker source and migration scripts are under `cloudflare/mopsentry-api/`.

The retired edge-function implementations have been removed. The historical SQL files are kept only so prior schema decisions are not lost.
