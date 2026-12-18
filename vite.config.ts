import { defineConfig } from 'vitest/config';

export default defineConfig(({ command }) => ({
  // Nuty (docs/REQUIREMENTS.md section 9) is built in small steps but released at once (owner, 2026-12-18): its parts
  // in Kraken are on in `npm run dev` (and in the tests), off in the live build. Vite writes `false` into every place
  // that asks, and the code behind it is left out of the published files (scripts/check-release.mjs makes sure).
  // Release day: `true` here, and the check removed from `npm run build`.
  define: { __NUTY_ENABLED__: JSON.stringify(command === 'serve') },
  // Relative links, so the built site works at https://gwiazda.github.io/kraken/ and in any folder.
  base: './',
  server: {
    // Fixed address: it must match the "Authorized JavaScript origins" of the Google OAuth client.
    host: 'localhost',
    port: 5173,
    strictPort: true,
  },
  test: {
    environment: 'node',
    // worker/: the Fakturownia middleman (docs/FAKTUROWNIA.md); nuty/: the Nuty site (not published yet). Both are
    // tested and type checked with the app.
    include: ['src/**/*.test.ts', 'worker/**/*.test.ts', 'nuty/**/*.test.ts'],
  },
}));
