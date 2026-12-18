import { describe, expect, it } from 'vitest';
import nuty from './index';
import { NUTY_NAME, SECURITY_HEADERS } from './page';

const get = (path: string, method = 'GET') => nuty.fetch(new Request(`http://localhost:8787${path}`, { method }));

describe('Nuty (not released yet): the "coming soon" page', () => {
  it('shows the page in Polish, with the strict security headers', async () => {
    const response = await get('/');
    expect(response.status).toBe(200);
    expect(response.headers.get('Content-Type')).toBe('text/html; charset=utf-8');
    for (const [name, value] of Object.entries(SECURITY_HEADERS)) expect(response.headers.get(name)).toBe(value);
    const html = await response.text();
    expect(html).toContain('<html lang="pl">');
    expect(html).toContain(`<h1>${NUTY_NAME}</h1>`);
    expect(html).not.toContain('<script');
  });

  it('allows no scripts and no outside sources', () => {
    const policy = SECURITY_HEADERS['Content-Security-Policy'] ?? '';
    expect(policy).toContain("default-src 'none'");
    expect(policy).not.toContain('script-src');
    expect(policy).toContain("frame-ancestors 'none'");
  });

  it('answers HEAD without a body, for a missing page too', async () => {
    const response = await get('/', 'HEAD');
    expect(response.status).toBe(200);
    expect(await response.text()).toBe('');
    const missing = await get('/admin', 'HEAD');
    expect(missing.status).toBe(404);
    expect(await missing.text()).toBe('');
  });

  it('has no other pages', async () => {
    const response = await get('/admin');
    expect(response.status).toBe(404);
    expect(response.headers.get('Content-Security-Policy')).toBe(SECURITY_HEADERS['Content-Security-Policy']);
  });

  it('refuses anything but reading', async () => {
    const response = await get('/', 'POST');
    expect(response.status).toBe(405);
    expect(response.headers.get('Allow')).toBe('GET, HEAD');
  });
});
