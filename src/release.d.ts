// Release switches, written in by Vite (vite.config.ts `define`).

/**
 * Nuty's parts in Kraken: true in `npm run dev` and the tests, false in the live build (not released yet). Only Vite
 * writes it in: never use it in `nuty/` or `worker/` (they run on Cloudflare, where it does not exist; tested).
 */
declare const __NUTY_ENABLED__: boolean;
