import { describe, expect, it } from 'vitest';
import { BAG_SIZES_G, FREE_SMALL_SIZES_G, formatBagSize, isBagSize, isFreeSmallSize } from './bagSizes';

describe('bag sizes', () => {
  it('are 250 g, 500 g and 1 kg (owner, 2026-11-16)', () => {
    expect(BAG_SIZES_G).toEqual([250, 500, 1000]);
    expect([250, 500, 1000, 300, 0, 1000.5].map(isBagSize)).toEqual([true, true, true, false, false, false]);
  });

  it('are written the Polish way', () => {
    expect(formatBagSize(250)).toBe('250 g');
    expect(formatBagSize(1000)).toBe('1 kg');
    expect(formatBagSize(1500)).toBe('1,5 kg');
  });
});

describe('free small sizes', () => {
  it('are 100 g and 150 g, only for a free bag, never a bag size (owner, 2026-12-10)', () => {
    expect(FREE_SMALL_SIZES_G).toEqual([100, 150]);
    expect([100, 150, 250, 120].map(isFreeSmallSize)).toEqual([true, true, false, false]);
    expect(FREE_SMALL_SIZES_G.some(isBagSize)).toBe(false);
  });
});
