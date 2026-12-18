// Nuty is not released yet (owner, 2026-12-18): the live build must not contain it. scripts/check-release.mjs looks
// for the mark Nuty's page writes; these tests keep the two in step and check the switch is on in development.

import { describe, expect, it } from 'vitest';
import { NUTY_RELEASE_MARK } from '.';

const CHECK = import.meta.glob<string>('/scripts/check-release.mjs', { query: '?raw', import: 'default', eager: true })['/scripts/check-release.mjs'] ?? '';
const APP = import.meta.glob<string>('/src/**/*.ts', { query: '?raw', import: 'default', eager: true });
const CLOUDFLARE = import.meta.glob<string>(['/nuty/src/**/*.ts', '/worker/src/**/*.ts'], { query: '?raw', import: 'default', eager: true });
const PAGE = import.meta.glob<string>('/src/features/nuty/page.ts', { query: '?raw', import: 'default', eager: true })['/src/features/nuty/page.ts'] ?? '';

describe('Nuty before its release', () => {
  it('the build check looks for the same mark the page writes', () => {
    expect(CHECK).toContain(`const MARK = '${NUTY_RELEASE_MARK}';`);
    expect(PAGE).toContain('root.dataset.release = NUTY_RELEASE_MARK;');
  });

  it('is loaded only whole and on demand (`import()`), so its mark goes wherever its code goes', () => {
    const outside = Object.entries(APP).filter(([file]) => !file.startsWith('/src/features/nuty/'));
    const staticImports = outside.filter(([, code]) => /^\s*(?:import|export)\b(?!\s*\()[^;(]*?['"][./]+(?:\/[\w-]+)*\/nuty(?:\/[\w.-]+)?['"]/m.test(code));
    expect(staticImports.map(([file]) => file)).toEqual([]);
    expect(outside.filter(([, code]) => /\bimport\(\s*['"][^'"]*\/features\/nuty['"]\s*\)/.test(code)).map(([file]) => file)).toEqual(['/src/main.ts']);
  });

  it('the switch is never used where Vite does not write it in (Cloudflare: nuty/, worker/)', () => {
    expect(Object.keys(CLOUDFLARE).length).toBeGreaterThan(0);
    expect(Object.entries(CLOUDFLARE).filter(([, code]) => code.includes('__NUTY_ENABLED__')).map(([file]) => file)).toEqual([]);
  });

  it('is on in development and the tests (vite.config.ts), where the live build has it off', () => {
    expect(__NUTY_ENABLED__).toBe(true);
  });
});
