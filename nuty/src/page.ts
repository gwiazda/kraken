// Nuty's pages, as HTML text. Apart from index.ts because Cloudflare reads every name index.ts exports as an
// entry point.

/** Every page is plain HTML with no scripts from elsewhere: a strict Content Security Policy (CLAUDE.md, security). */
export const SECURITY_HEADERS: Readonly<Record<string, string>> = {
  'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; img-src 'self'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'",
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
};

/** The name customers see. One place, so it can still change before the first bags are printed. */
export const NUTY_NAME = 'Nuty';

export function comingSoonPage(): string {
  return `<!doctype html>
<html lang="pl">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${NUTY_NAME} · Krak Coffee</title>
<style>
  body { margin: 0; min-height: 100vh; display: grid; place-items: center; background: #111; color: #d7ff3a; font-family: system-ui, sans-serif; text-align: center; padding: 16px; box-sizing: border-box; }
  h1 { font-size: 2.5rem; margin: 0 0 8px; }
  p { color: #eee; margin: 0; }
</style>
</head>
<body>
<main>
<h1>${NUTY_NAME}</h1>
<p>Wkrótce: powiedz nam, co czujesz w kawie Krak.</p>
</main>
</body>
</html>
`;
}
