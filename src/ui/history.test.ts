import { describe, expect, it } from 'vitest';
import { HOME_SCREEN, screenOf, stateFor } from './history';

describe('screenOf', () => {
  it('reads back the marker Kraken stored', () => {
    for (const screen of ['dashboard', 'lots', 'lot-form', 'roasts', 'roast-form', 'sync', 'products', 'product-form', 'planner', 'offer', 'sales', 'sale-form', 'clients', 'client-form', 'packaging', 'settings', 'nuty'] as const) expect(screenOf(stateFor(screen))).toBe(screen);
  });

  it.each([null, undefined, {}, { kraken: 'something-else' }, 'lots'])('falls back to the home screen, the Pulpit, for %j', (state) => {
    expect(HOME_SCREEN).toBe('dashboard'); // owner, 2026-11-29: Kraken opens on the Pulpit
    expect(screenOf(state)).toBe('dashboard');
  });
});
