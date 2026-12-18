// Nuty (docs/REQUIREMENTS.md section 9): the page a customer opens from the QR code on a bag, to say what they taste.
// NOT RELEASED YET (owner, 2026-12-18): runs only on the owner's computer. This first version only says "wkrótce".
// Runs on Cloudflare's servers once released; tested and type checked with Kraken.

import { SECURITY_HEADERS, comingSoonPage } from './page';

// Cloudflare reads every name this file exports as an entry point: only the handler is exported.
export default {
  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);
    if (request.method !== 'GET' && request.method !== 'HEAD') {
      return new Response('Metoda niedozwolona', { status: 405, headers: { ...SECURITY_HEADERS, Allow: 'GET, HEAD' } });
    }
    const head = request.method === 'HEAD'; // the same answer, without its body
    if (url.pathname !== '/') return new Response(head ? null : 'Nie ma takiej strony', { status: 404, headers: { ...SECURITY_HEADERS, 'Content-Type': 'text/plain; charset=utf-8' } });
    return new Response(head ? null : comingSoonPage(), { headers: { ...SECURITY_HEADERS, 'Content-Type': 'text/html; charset=utf-8' } });
  },
};
